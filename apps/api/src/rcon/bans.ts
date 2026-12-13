import type { DbClient, DbTransaction } from '@ormod/database'
import { and, ban, banServer, eq, isNull, sql } from '@ormod/database'
import type { RconContext } from './manager.js'

// Serializes ban writes for one player, so servers reporting together, a
// panel ban and a lift each see the rows the others wrote.
export const lockPlayer = async (
  tx: DbTransaction,
  organizationId: string,
  steamId: string
): Promise<void> => {
  await tx.execute(
    sql`select pg_advisory_xact_lock(hashtextextended(${`${organizationId}:${steamId}`}, 0))`
  )
}

const activeRow = (serverId: string, steamId: string) => {
  return and(
    eq(banServer.serverId, serverId),
    eq(banServer.steamId, steamId),
    isNull(banServer.liftedAt)
  )
}

// The ban is lifted once none of its server rows is active.
export const closeIfDone = async (
  tx: DbTransaction,
  banId: string,
  lift: { liftedByUserId: string | null; liftReason: string | null }
): Promise<void> => {
  await tx
    .update(ban)
    .set({ liftedAt: new Date(), ...lift })
    .where(
      and(
        eq(ban.id, banId),
        isNull(ban.liftedAt),
        sql`not exists (select 1 from ${banServer} where ${banServer.banId} = ${banId} and ${banServer.liftedAt} is null)`
      )
    )
}

// A player banned in game on several servers is one ban with a row per
// server. An active row on this server already covers it, which also makes
// the game's echo of a panel ban a no-op.
export const recordGameBan = async (
  db: DbClient,
  ctx: RconContext,
  steamId: string,
  reason: string
): Promise<void> => {
  const { organizationId, serverId } = ctx
  await db.transaction(async (tx) => {
    await lockPlayer(tx, organizationId, steamId)
    const [covered] = await tx
      .select({ id: banServer.id })
      .from(banServer)
      .where(activeRow(serverId, steamId))
      .limit(1)
    if (covered) return

    const [existing] = await tx
      .select({ id: ban.id })
      .from(ban)
      .where(
        and(
          eq(ban.organizationId, organizationId),
          eq(ban.type, 'player'),
          eq(ban.steamId, steamId),
          eq(ban.source, 'game'),
          isNull(ban.liftedAt)
        )
      )
      .limit(1)
    let banId = existing?.id
    if (!banId) {
      const [created] = await tx
        .insert(ban)
        .values({
          organizationId,
          type: 'player',
          steamId,
          reason,
          scope: 'servers',
          source: 'game',
        })
        .returning({ id: ban.id })
      banId = created!.id
    }
    await tx
      .insert(banServer)
      .values({ banId, serverId, steamId, reason, source: 'game' })
  })
}

// Lifts only this server's row, whoever placed the ban.
export const recordGameUnban = async (
  db: DbClient,
  ctx: RconContext,
  steamId: string
): Promise<void> => {
  await db.transaction(async (tx) => {
    await lockPlayer(tx, ctx.organizationId, steamId)
    const [row] = await tx
      .update(banServer)
      .set({ liftedAt: new Date(), liftSource: 'game' })
      .where(activeRow(ctx.serverId, steamId))
      .returning({ banId: banServer.banId })
    if (row) {
      await closeIfDone(tx, row.banId, {
        liftedByUserId: null,
        liftReason: null,
      })
    }
  })
}

// Read only: the game's ban list wins, and nothing is sent back to it.
export const syncBans = async (
  db: DbClient,
  ctx: RconContext
): Promise<void> => {
  const listedAt = new Date()
  const { bans } = await ctx.rcon.bans.list()
  const active = await db
    .select({ steamId: banServer.steamId, bannedAt: banServer.bannedAt })
    .from(banServer)
    .where(
      and(eq(banServer.serverId, ctx.serverId), isNull(banServer.liftedAt))
    )
  const listed = new Set(
    bans.map((entry) => {
      return entry.steamId
    })
  )
  const known = new Set(
    active.map((entry) => {
      return entry.steamId
    })
  )

  for (const { steamId, bannedAt } of active) {
    // a panel ban sent after the list was read is not missing from the game
    if (listed.has(steamId) || bannedAt >= listedAt) continue
    await recordGameUnban(db, ctx, steamId)
  }
  for (const entry of bans) {
    if (known.has(entry.steamId)) continue
    await recordGameBan(db, ctx, entry.steamId, entry.reason)
  }
}
