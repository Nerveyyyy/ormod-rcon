import type { SQL } from '@ormod/database'
import {
  and,
  eq,
  inArray,
  isNull,
  ne,
  or,
  player,
  playerSession,
} from '@ormod/database'
import type { RconContext } from '../manager.js'
import type { EventHandlers, IngestDeps } from './types.js'

export const sessionHandlers = (
  deps: IngestDeps
): Pick<EventHandlers, 'player.join' | 'player.leave'> & {
  reconcile: (ctx: RconContext) => Promise<void>
} => {
  const { db, log, live } = deps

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
      const { players } = await ctx.rcon.players.list()
      const now = new Date()
      const open = await db
        .select()
        .from(playerSession)
        .where(
          and(
            eq(playerSession.serverId, ctx.serverId),
            isNull(playerSession.leftAt)
          )
        )
      const openIds = new Set(
        open.map((session) => {
          return session.steamId
        })
      )
      const onlineIds = new Set(
        players.map((entry) => {
          return entry.steamId
        })
      )

      const gone = open.filter((session) => {
        return !onlineIds.has(session.steamId)
      })
      if (gone.length > 0) {
        await closeSessions(
          ctx,
          inArray(
            playerSession.id,
            gone.map((session) => {
              return session.id
            })
          ),
          { leftAt: now, inferred: true }
        )
      }

      for (const entry of players) {
        if (openIds.has(entry.steamId)) continue
        await touchPlayer(
          ctx.organizationId,
          entry.steamId,
          entry.displayName,
          now
        )
        const rows = await db
          .insert(playerSession)
          .values({
            serverId: ctx.serverId,
            steamId: entry.steamId,
            joinedAt: now,
            name: entry.displayName,
            ip: entry.ip,
            inferred: true,
          })
          .returning()
        publish(ctx, rows)
      }
    },
  }
}
