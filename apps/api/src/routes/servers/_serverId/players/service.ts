import type { DbClient } from '@ormod/database'
import { and, eq, isNull, playerSession, playerSnapshot } from '@ormod/database'
import type { Redis } from '@ormod/redis'
import { assertServer } from '../../../../lib/assert-server.js'
import { sendKick } from '../../../../lib/kick.js'
import type { Handler } from '../../../../lib/server.js'
import { toWire } from '../../../../lib/wire.js'
import type {
  getPlayerCombatLogSchema,
  getPlayerDataSchema,
  getPlayerInventorySchema,
  getPlayerPartySchema,
  kickPlayerSchema,
  listOnlinePlayersSchema,
  messagePlayerSchema,
  teleportPlayerSchema,
} from './schemas.js'

export const listOnlinePlayers: Handler<
  typeof listOnlinePlayersSchema
> = async (request) => {
  const { db } = request.server
  const { serverId } = request.params
  await assertServer(db, request.member.organizationId, serverId)
  const rows = await db
    .select({
      steamId: playerSession.steamId,
      name: playerSession.name,
      ip: playerSession.ip,
      joinedAt: playerSession.joinedAt,
    })
    .from(playerSession)
    .where(
      and(eq(playerSession.serverId, serverId), isNull(playerSession.leftAt))
    )
    .orderBy(playerSession.name)
  return { items: rows.map(toWire) }
}

export const kickPlayer: Handler<typeof kickPlayerSchema> = async (
  request,
  reply
) => {
  const { steamId, serverId } = request.params
  const reason = request.body?.reason
  await sendKick(request.server.redis, request.rcon, serverId, steamId, reason)
  request.server.live.emit('moderation', {
    organizationId: request.member.organizationId,
    kind: 'kick',
    steamId,
    reason: reason ?? null,
    serverIds: [serverId],
  })
  return reply.code(204).send()
}

export const messagePlayer: Handler<typeof messagePlayerSchema> = async (
  request,
  reply
) => {
  await request.rcon.players.message(
    request.params.steamId,
    request.body.message
  )
  return reply.code(204).send()
}

export const teleportPlayer: Handler<typeof teleportPlayerSchema> = async (
  request,
  reply
) => {
  const { to } = request.body
  const { players } = request.rcon
  const { steamId } = request.params
  await players.teleport(steamId, 'steamId' in to ? to.steamId : to)
  return reply.code(204).send()
}

const CACHE_SECONDS = 900

interface Cached<T> {
  fetchedAt: string
  data: T
}

interface Read<T> {
  serverId: string
  steamId: string
  kind: typeof playerSnapshot.$inferInsert.kind
  userId: string
  refresh: boolean
  fetch: () => Promise<T>
}

// A hit returns the cache. A miss asks the game, caches the answer and keeps a
// snapshot row. A refresh asks the game and overwrites the cache, with no row.
const readOnDemand = async <T>(
  db: DbClient,
  redis: Redis,
  read: Read<T>
): Promise<Cached<T>> => {
  const { serverId, steamId, kind, userId, refresh } = read
  const key = `snapshot:${serverId}:${kind}:${steamId}`
  const hit = refresh ? null : await redis.get(key)
  if (hit) return JSON.parse(hit) as Cached<T>

  const data = await read.fetch()
  const fresh = { fetchedAt: new Date().toISOString(), data }
  await redis.set(key, JSON.stringify(fresh), 'EX', CACHE_SECONDS)
  if (!refresh) {
    await db
      .insert(playerSnapshot)
      .values({ serverId, steamId, kind, data, requestedByUserId: userId })
  }
  return fresh
}

export const getPlayerData: Handler<typeof getPlayerDataSchema> = async (
  request
) => {
  const { db, redis } = request.server
  const { players } = request.rcon
  const { serverId, steamId } = request.params
  return readOnDemand(db, redis, {
    serverId,
    steamId,
    kind: 'playerdata',
    userId: request.member.userId,
    refresh: request.query.refresh,
    fetch: () => {
      return players.get(steamId)
    },
  })
}

export const getPlayerCombatLog: Handler<
  typeof getPlayerCombatLogSchema
> = async (request) => {
  const { db, redis } = request.server
  const { players } = request.rcon
  const { serverId, steamId } = request.params
  return readOnDemand(db, redis, {
    serverId,
    steamId,
    kind: 'combatlog',
    userId: request.member.userId,
    refresh: request.query.refresh,
    fetch: () => {
      return players.combatLog(steamId)
    },
  })
}

export const getPlayerInventory: Handler<
  typeof getPlayerInventorySchema
> = async (request) => {
  const { db, redis } = request.server
  const { players } = request.rcon
  const { serverId, steamId } = request.params
  return readOnDemand(db, redis, {
    serverId,
    steamId,
    kind: 'inventory',
    userId: request.member.userId,
    refresh: request.query.refresh,
    fetch: () => {
      return players.inventory(steamId)
    },
  })
}

export const getPlayerParty: Handler<typeof getPlayerPartySchema> = async (
  request
) => {
  const { db, redis } = request.server
  const { players } = request.rcon
  const { serverId, steamId } = request.params
  return readOnDemand(db, redis, {
    serverId,
    steamId,
    kind: 'party',
    userId: request.member.userId,
    refresh: request.query.refresh,
    fetch: () => {
      return players.party(steamId)
    },
  })
}
