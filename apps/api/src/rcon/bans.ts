import type { DbClient, SQL } from '@ormod/database'
import {
  and,
  ban,
  banServer,
  eq,
  inArray,
  isNotNull,
  isNull,
  or,
  sql,
} from '@ormod/database'
import type { FastifyBaseLogger } from 'fastify'
import type { RconContext } from './manager.js'

export interface BanDeps {
  db: DbClient
  log: FastifyBaseLogger
}

// scope all, or a ban_server row for this server
export const coversServer = (serverId: string): SQL | undefined => {
  return or(
    eq(ban.scope, 'all'),
    sql`exists (select 1 from ${banServer} where ${banServer.banId} = ${ban.id} and ${banServer.serverId} = ${serverId})`
  )
}

const playerBansOn = (organizationId: string, serverId: string) => {
  return and(
    eq(ban.organizationId, organizationId),
    eq(ban.type, 'player'),
    coversServer(serverId)
  )
}

export const activeOn = (
  organizationId: string,
  serverId: string,
  steamId: string
) => {
  return and(
    playerBansOn(organizationId, serverId),
    eq(ban.steamId, steamId),
    isNull(ban.liftedAt)
  )
}

export const attempt = async (
  log: FastifyBaseLogger,
  serverId: string,
  what: string,
  run: () => Promise<unknown>
): Promise<void> => {
  try {
    await run()
  } catch (err) {
    log.warn({ err, serverId, what }, 'could not send to game')
  }
}

// Adds a game ban the panel does not know yet. A player banned on several
// servers stays one ban with a row per server. The lock keeps servers that
// become ready together from each creating their own.
export const importGameBan = async (
  db: DbClient,
  ctx: RconContext,
  steamId: string,
  reason: string
): Promise<void> => {
  const { organizationId, serverId } = ctx
  await db.transaction(async (tx) => {
    await tx.execute(
      sql`select pg_advisory_xact_lock(hashtextextended(${`${organizationId}:${steamId}`}, 0))`
    )
    const [covered] = await tx
      .select({ id: ban.id })
      .from(ban)
      .where(activeOn(organizationId, serverId, steamId))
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
    await tx.insert(banServer).values({ banId, serverId }).onConflictDoNothing()
  })
}

// Drops this server from the player's game ban. The last server lifts the
// ban, so the other servers keep theirs until they report their own unban.
export const removeGameBan = async (
  db: DbClient,
  ctx: RconContext,
  steamId: string
): Promise<void> => {
  const { organizationId, serverId } = ctx
  await db.transaction(async (tx) => {
    const [row] = await tx
      .select({ id: ban.id })
      .from(ban)
      .where(
        and(activeOn(organizationId, serverId, steamId), eq(ban.source, 'game'))
      )
      .limit(1)
      .for('update')
    if (!row) return
    const rows = await tx
      .select()
      .from(banServer)
      .where(eq(banServer.banId, row.id))
    if (rows.length > 1) {
      await tx
        .delete(banServer)
        .where(
          and(eq(banServer.banId, row.id), eq(banServer.serverId, serverId))
        )
      return
    }
    await tx
      .update(ban)
      .set({ liftedAt: new Date(), liftReason: 'unbanned in game' })
      .where(eq(ban.id, row.id))
  })
}

// A player joining a server where they are banned gets the ban sent again, and
// the game kicks them. The send is not awaited, so it cannot stall ingest.
export const enforceOnJoin = async (
  deps: BanDeps,
  ctx: RconContext,
  steamId: string
): Promise<void> => {
  const [row] = await deps.db
    .select({ reason: ban.reason })
    .from(ban)
    .where(activeOn(ctx.organizationId, ctx.serverId, steamId))
    .limit(1)
  if (!row) return
  void attempt(deps.log, ctx.serverId, 'send ban on join', () => {
    return ctx.rcon.bans.add(steamId, row.reason)
  })
}

export const syncBans = async (
  deps: BanDeps,
  ctx: RconContext
): Promise<void> => {
  const { db, log } = deps
  const { organizationId, serverId, rcon } = ctx
  const { bans: gameBans } = await rcon.bans.list()
  const gameIds = new Set(
    gameBans.map((entry) => {
      return entry.steamId
    })
  )

  const active = await db
    .select({ steamId: ban.steamId, reason: ban.reason, source: ban.source })
    .from(ban)
    .where(and(playerBansOn(organizationId, serverId), isNull(ban.liftedAt)))
  const activeIds = new Set(
    active.map((entry) => {
      return entry.steamId
    })
  )

  const liftedRows =
    gameIds.size === 0
      ? []
      : await db
          .selectDistinct({ steamId: ban.steamId })
          .from(ban)
          .where(
            and(
              playerBansOn(organizationId, serverId),
              isNotNull(ban.liftedAt),
              inArray(ban.steamId, [...gameIds])
            )
          )
  const lifted = new Set(
    liftedRows
      .map((entry) => {
        return entry.steamId!
      })
      .filter((id) => {
        return !activeIds.has(id)
      })
  )

  for (const steamId of lifted) {
    await attempt(log, serverId, 'send unban', () => {
      return rcon.bans.remove(steamId)
    })
  }
  for (const entry of active) {
    if (entry.source !== 'panel' || gameIds.has(entry.steamId!)) continue
    await attempt(log, serverId, 'send ban', () => {
      return rcon.bans.add(entry.steamId!, entry.reason)
    })
  }
  // the game is the source of truth for the bans it holds itself
  for (const entry of active) {
    if (entry.source !== 'game' || gameIds.has(entry.steamId!)) continue
    await removeGameBan(db, ctx, entry.steamId!)
  }
  for (const entry of gameBans) {
    if (activeIds.has(entry.steamId) || lifted.has(entry.steamId)) continue
    await importGameBan(db, ctx, entry.steamId, entry.reason)
  }
}
