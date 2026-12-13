import type { PgColumn } from '@ormod/database'
import {
  and,
  anticheatAlert,
  chatMessage,
  connectionGap,
  eq,
  gameAudit,
  getTableColumns,
  ilike,
  or,
  player,
  playerDeath,
  serverTimeline,
} from '@ormod/database'
import { assertServer } from '#lib/assert-server.js'
import { escapeLike, paginate } from '#lib/paginate.js'
import type { Handler } from '#lib/server.js'
import { toWire } from '#lib/wire.js'
import type {
  listAnticheatAlertsSchema,
  listChatSchema,
  listConnectionGapsSchema,
  listDeathsSchema,
  listGameAuditSchema,
  listServerTimelineSchema,
  TimelineKind,
} from './schemas.js'

// names are not on the events, the player table keeps the last known one
const nameOf = (organizationId: string, steamId: PgColumn) => {
  return and(
    eq(player.organizationId, organizationId),
    eq(player.steamId, steamId)
  )
}

export const listChat: Handler<typeof listChatSchema> = async (request) => {
  const { db } = request.server
  const { serverId } = request.params
  const { q, steamId } = request.query
  await assertServer(db, request.member.organizationId, serverId)
  const { items, nextCursor } = await paginate(
    request.query,
    {
      sortColumns: { occurredAt: chatMessage.occurredAt },
      idColumn: chatMessage.id,
      where: and(
        eq(chatMessage.serverId, serverId),
        q ? ilike(chatMessage.message, `%${escapeLike(q)}%`) : undefined,
        steamId ? eq(chatMessage.steamId, steamId) : undefined
      ),
    },
    ({ where, orderBy, limit }) => {
      return db
        .select()
        .from(chatMessage)
        .where(where)
        .orderBy(...orderBy)
        .limit(limit)
    }
  )
  return { items: items.map(toWire), nextCursor }
}

export const listDeaths: Handler<typeof listDeathsSchema> = async (request) => {
  const { db } = request.server
  const { serverId } = request.params
  const { steamId } = request.query
  const { organizationId } = request.member
  await assertServer(db, organizationId, serverId)
  const { items, nextCursor } = await paginate(
    request.query,
    {
      sortColumns: { occurredAt: playerDeath.occurredAt },
      idColumn: playerDeath.id,
      where: and(
        eq(playerDeath.serverId, serverId),
        // a player's deaths and the deaths they caused
        steamId
          ? or(
              eq(playerDeath.steamId, steamId),
              eq(playerDeath.killerSteamId, steamId)
            )
          : undefined
      ),
    },
    ({ where, orderBy, limit }) => {
      return db
        .select({ ...getTableColumns(playerDeath), name: player.name })
        .from(playerDeath)
        .leftJoin(player, nameOf(organizationId, playerDeath.steamId))
        .where(where)
        .orderBy(...orderBy)
        .limit(limit)
    }
  )
  return { items: items.map(toWire), nextCursor }
}

export const listAnticheatAlerts: Handler<
  typeof listAnticheatAlertsSchema
> = async (request) => {
  const { db } = request.server
  const { serverId } = request.params
  const { steamId } = request.query
  const { organizationId } = request.member
  await assertServer(db, organizationId, serverId)
  const { items, nextCursor } = await paginate(
    request.query,
    {
      sortColumns: { occurredAt: anticheatAlert.occurredAt },
      idColumn: anticheatAlert.id,
      where: and(
        eq(anticheatAlert.serverId, serverId),
        steamId ? eq(anticheatAlert.steamId, steamId) : undefined
      ),
    },
    ({ where, orderBy, limit }) => {
      return db
        .select({ ...getTableColumns(anticheatAlert), name: player.name })
        .from(anticheatAlert)
        .leftJoin(player, nameOf(organizationId, anticheatAlert.steamId))
        .where(where)
        .orderBy(...orderBy)
        .limit(limit)
    }
  )
  return { items: items.map(toWire), nextCursor }
}

export const listGameAudit: Handler<typeof listGameAuditSchema> = async (
  request
) => {
  const { db } = request.server
  const { serverId } = request.params
  const { kind, steamId } = request.query
  await assertServer(db, request.member.organizationId, serverId)
  const { items, nextCursor } = await paginate(
    request.query,
    {
      sortColumns: { occurredAt: gameAudit.occurredAt },
      idColumn: gameAudit.id,
      where: and(
        eq(gameAudit.serverId, serverId),
        steamId ? eq(gameAudit.steamId, steamId) : undefined,
        kind ? eq(gameAudit.kind, kind) : undefined
      ),
    },
    ({ where, orderBy, limit }) => {
      return db
        .select()
        .from(gameAudit)
        .where(where)
        .orderBy(...orderBy)
        .limit(limit)
    }
  )
  return { items: items.map(toWire), nextCursor }
}

export const listConnectionGaps: Handler<
  typeof listConnectionGapsSchema
> = async (request) => {
  const { db } = request.server
  const { serverId } = request.params
  await assertServer(db, request.member.organizationId, serverId)
  const { items, nextCursor } = await paginate(
    request.query,
    {
      sortColumns: { startedAt: connectionGap.startedAt },
      idColumn: connectionGap.id,
      where: eq(connectionGap.serverId, serverId),
    },
    ({ where, orderBy, limit }) => {
      return db
        .select()
        .from(connectionGap)
        .where(where)
        .orderBy(...orderBy)
        .limit(limit)
    }
  )
  return { items: items.map(toWire), nextCursor }
}

export const listServerTimeline: Handler<
  typeof listServerTimelineSchema
> = async (request) => {
  const { db } = request.server
  const { serverId } = request.params
  const { steamId } = request.query
  await assertServer(db, request.member.organizationId, serverId)
  const { items, nextCursor } = await paginate(
    request.query,
    {
      sortColumns: { occurredAt: serverTimeline.occurredAt },
      idColumn: serverTimeline.id,
      where: and(
        eq(serverTimeline.serverId, serverId),
        steamId ? eq(serverTimeline.steamId, steamId) : undefined
      ),
    },
    ({ where, orderBy, limit }) => {
      return db
        .select()
        .from(serverTimeline)
        .where(where)
        .orderBy(...orderBy)
        .limit(limit)
    }
  )
  const entries = items.map((item) => {
    return toWire({ ...item, kind: item.kind as TimelineKind })
  })
  return { items: entries, nextCursor }
}
