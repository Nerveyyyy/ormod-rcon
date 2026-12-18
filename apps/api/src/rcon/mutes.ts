import type { DbClient } from '@ormod/database'
import { and, eq, isNull, playerMute } from '@ormod/database'
import type { Rcon } from 'ormod-rcon'
import { RconError } from 'ormod-rcon'
import type { RconContext } from './manager.js'

const open = (serverId: string) => {
  return and(eq(playerMute.serverId, serverId), isNull(playerMute.unmutedAt))
}

const ignoring = async (
  run: () => Promise<unknown>,
  code: string,
  message: RegExp
): Promise<void> => {
  try {
    await run()
  } catch (err) {
    if (
      err instanceof RconError &&
      err.code === code &&
      message.test(err.message)
    ) {
      return
    }
    throw err
  }
}

const sendMute = (rcon: Rcon, steamId: string): Promise<void> => {
  return ignoring(
    () => {
      return rcon.mutes.add(steamId)
    },
    'INVALID_ARGS',
    /already muted/i
  )
}

const sendUnmute = (rcon: Rcon, steamId: string): Promise<void> => {
  return ignoring(
    () => {
      return rcon.mutes.remove(steamId)
    },
    'PLAYER_NOT_FOUND',
    /not muted/i
  )
}

export const applyMute = async (
  db: DbClient,
  serverId: string,
  steamId: string,
  rcon: Rcon | null,
  by: { userId: string; reason: string | null }
): Promise<void> => {
  if (rcon) await sendMute(rcon, steamId)
  await db
    .insert(playerMute)
    .values({
      serverId,
      steamId,
      reason: by.reason,
      source: 'panel',
      mutedByUserId: by.userId,
    })
    // a mute the game already had becomes the panel's, so a restart keeps it
    .onConflictDoUpdate({
      target: [playerMute.serverId, playerMute.steamId],
      targetWhere: isNull(playerMute.unmutedAt),
      set: { source: 'panel', reason: by.reason, mutedByUserId: by.userId },
      setWhere: eq(playerMute.source, 'game'),
    })
}

export const liftMute = async (
  db: DbClient,
  serverId: string,
  steamId: string,
  rcon: Rcon | null,
  userId: string
): Promise<void> => {
  if (rcon) await sendUnmute(rcon, steamId)
  await db
    .update(playerMute)
    .set({
      unmutedAt: new Date(),
      unmutedByUserId: userId,
      unmutePending: !rcon,
    })
    .where(and(open(serverId), eq(playerMute.steamId, steamId)))
}

// The game forgets mutes on restart, so a reapply sends the panel's open ones
// back first. The reconcile then follows the game's list, and never closes a
// row it was just handed.
export const syncMutes = async (
  db: DbClient,
  ctx: RconContext,
  { reapply }: { reapply: boolean }
): Promise<void> => {
  const { serverId, rcon } = ctx
  // an unmute made while the server was offline never reached the game
  const pending = await db
    .select()
    .from(playerMute)
    .where(
      and(eq(playerMute.serverId, serverId), eq(playerMute.unmutePending, true))
    )
  for (const row of pending) {
    const [remuted] = await db
      .select({ id: playerMute.id })
      .from(playerMute)
      .where(and(open(serverId), eq(playerMute.steamId, row.steamId)))
    if (!remuted) await sendUnmute(rcon, row.steamId)
    await db
      .update(playerMute)
      .set({ unmutePending: false })
      .where(eq(playerMute.id, row.id))
  }
  const rows = await db.select().from(playerMute).where(open(serverId))
  const resent = new Set<string>()
  if (reapply) {
    for (const row of rows) {
      if (row.source !== 'panel') continue
      await sendMute(rcon, row.steamId)
      resent.add(row.steamId)
    }
  }

  const listedAt = new Date()
  const { mutes } = await rcon.mutes.list()
  const listed = new Set(mutes)
  const known = new Set(
    rows.map((row) => {
      return row.steamId
    })
  )

  for (const row of rows) {
    // a panel mute sent after the list was read is not missing from the game
    if (
      listed.has(row.steamId) ||
      resent.has(row.steamId) ||
      row.mutedAt >= listedAt
    ) {
      continue
    }
    await db
      .update(playerMute)
      .set({ unmutedAt: new Date() })
      .where(eq(playerMute.id, row.id))
  }
  for (const steamId of mutes) {
    if (known.has(steamId)) continue
    await db
      .insert(playerMute)
      .values({ serverId, steamId, source: 'game' })
      .onConflictDoNothing()
  }
}
