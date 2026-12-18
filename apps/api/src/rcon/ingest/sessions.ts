import type { SQL } from '@ormod/database'
import { and, eq, isNull, ne, or, player, playerSession } from '@ormod/database'
import type { PlayerEntry } from 'ormod-rcon'
import type { RconContext } from '../manager.js'
import type { EventHandlers, IngestDeps } from './types.js'

// a player still loading has no usable position or session yet
export const isReadyPlayer = (entry: PlayerEntry): boolean => {
  return entry.ready && entry.steamId !== '' && entry.steamId !== '0'
}

// long enough for a late player.join or player.leave event to arrive first
const REPAIR_AFTER_MS = 10_000

interface Pending {
  // open session id -> when it first went missing from getplayers
  gone: Map<string, Date>
  // steam id -> when it first showed up without an open session
  joined: Map<string, Date>
}

export const sessionHandlers = (
  deps: IngestDeps
): Pick<EventHandlers, 'player.join' | 'player.leave'> & {
  reconcile: (ctx: RconContext) => Promise<void>
  repair: (ctx: RconContext, players: PlayerEntry[]) => Promise<void>
} => {
  const { db, log, live } = deps
  const pending = new Map<string, Pending>()

  const touchPlayer = async (
    organizationId: string,
    steamId: string,
    name: string,
    at: Date
  ) => {
    await db
      .insert(player)
      .values({
        organizationId,
        steamId,
        name,
        firstSeenAt: at,
        lastSeenAt: at,
      })
      .onConflictDoUpdate({
        target: [player.organizationId, player.steamId],
        set: { name, lastSeenAt: at },
      })
  }

  const publish = (
    ctx: RconContext,
    rows: (typeof playerSession.$inferSelect)[]
  ) => {
    for (const data of rows) {
      live.emit('record', {
        serverId: ctx.serverId,
        organizationId: ctx.organizationId,
        topic: 'session',
        data,
      })
    }
  }

  // on ready a mismatch is fixed at once. A poll fixes it once it has shown
  // for REPAIR_AFTER_MS, dated from the first sighting.
  const repair = async (
    ctx: RconContext,
    players: PlayerEntry[],
    immediate: boolean
  ) => {
    const now = new Date()
    const before = pending.get(ctx.serverId)
    const next: Pending = { gone: new Map(), joined: new Map() }
    pending.set(ctx.serverId, next)

    const open = await db
      .select()
      .from(playerSession)
      .where(
        and(
          eq(playerSession.serverId, ctx.serverId),
          isNull(playerSession.leftAt)
        )
      )
    const listed = new Set(
      players.map((entry) => {
        return entry.steamId
      })
    )
    const openIds = new Set(
      open.map((session) => {
        return session.steamId
      })
    )

    for (const session of open) {
      if (listed.has(session.steamId)) continue
      const first = immediate ? now : (before?.gone.get(session.id) ?? now)
      if (!immediate && now.getTime() - first.getTime() < REPAIR_AFTER_MS) {
        next.gone.set(session.id, first)
        continue
      }
      await closeSessions(ctx, eq(playerSession.id, session.id), {
        leftAt: new Date(Math.max(first.getTime(), session.joinedAt.getTime())),
        inferred: true,
      })
    }

    for (const entry of players.filter(isReadyPlayer)) {
      if (openIds.has(entry.steamId)) continue
      const first = immediate ? now : (before?.joined.get(entry.steamId) ?? now)
      if (!immediate && now.getTime() - first.getTime() < REPAIR_AFTER_MS) {
        next.joined.set(entry.steamId, first)
        continue
      }
      await touchPlayer(
        ctx.organizationId,
        entry.steamId,
        entry.displayName,
        first
      )
      const rows = await db
        .insert(playerSession)
        .values({
          serverId: ctx.serverId,
          steamId: entry.steamId,
          joinedAt: first,
          name: entry.displayName,
          ip: entry.ip,
          inferred: true,
        })
        .returning()
      publish(ctx, rows)
    }
  }

  const closeSessions = async (
    ctx: RconContext,
    where: SQL | undefined,
    set: Partial<typeof playerSession.$inferInsert>
  ) => {
    const rows = await db
      .update(playerSession)
      .set(set)
      .where(where)
      .returning()
    publish(ctx, rows)
    return rows
  }

  return {
    'player.join': async (ctx, event, at, id) => {
      await touchPlayer(
        ctx.organizationId,
        event.steamId,
        event.displayName,
        at
      )
      // a repeated join id must not close the session it opened
      await closeSessions(
        ctx,
        and(
          eq(playerSession.serverId, ctx.serverId),
          eq(playerSession.steamId, event.steamId),
          isNull(playerSession.leftAt),
          or(isNull(playerSession.eventId), ne(playerSession.eventId, id))
        ),
        { leftAt: at, inferred: true }
      )
      const rows = await db
        .insert(playerSession)
        .values({
          serverId: ctx.serverId,
          steamId: event.steamId,
          eventId: id,
          joinedAt: at,
          name: event.displayName,
          ip: event.ip,
          ownerSteamId: event.ownerSteamId || null,
        })
        .onConflictDoNothing({
          target: [playerSession.serverId, playerSession.eventId],
        })
        .returning()
      publish(ctx, rows)
    },

    'player.leave': async (ctx, event, at) => {
      const rows = await closeSessions(
        ctx,
        and(
          eq(playerSession.serverId, ctx.serverId),
          eq(playerSession.steamId, event.steamId),
          isNull(playerSession.leftAt)
        ),
        { leftAt: at, leaveReason: event.reason }
      )
      if (rows.length === 0) {
        log.debug({ serverId: ctx.serverId }, 'leave without an open session')
        return
      }
      await db
        .update(player)
        .set({ lastSeenAt: at })
        .where(
          and(
            eq(player.organizationId, ctx.organizationId),
            eq(player.steamId, event.steamId)
          )
        )
    },

    reconcile: async (ctx) => {
      pending.delete(ctx.serverId)
      const { players } = await ctx.rcon.players.list()
      await repair(ctx, players, true)
    },

    repair: (ctx, players) => {
      return repair(ctx, players, false)
    },
  }
}
