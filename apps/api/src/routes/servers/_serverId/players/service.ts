import type { DbClient } from '@ormod/database'
import {
  and,
  desc,
  eq,
  inArray,
  isNull,
  playerSession,
  playerSnapshot,
} from '@ormod/database'
import type { Redis } from '@ormod/redis'
import type { z } from 'zod'
import { assertServer, orgServers } from '#lib/assert-server.js'
import { sendKick } from '#lib/kick.js'
import { paginate } from '#lib/paginate.js'
import { hasPublicIp } from '#lib/public-ip.js'
import type { Handler } from '#lib/server.js'
import { toWire } from '#lib/wire.js'
import type { SnapshotKind } from '#rcon/snapshots.js'
import { storeSnapshot } from '#rcon/snapshots.js'
import type {
  getPlayerCombatLogSchema,
  getPlayerDataSchema,
  getPlayerInventorySchema,
  getPlayerPartySchema,
  kickPlayerSchema,
  listOnlinePlayersSchema,
  listPlayerSnapshotsSchema,
  messagePlayerSchema,
  PlayerSnapshot,
  teleportPlayerSchema,
  unstickPlayerSchema,
} from './schemas.js'

export const listOnlinePlayers: Handler<
  typeof listOnlinePlayersSchema
> = async (request) => {
  const { db } = request.server
  const { serverId } = request.params
  const { organizationId } = request.member
  await assertServer(db, organizationId, serverId)
  const rows = await db
    .select({
      steamId: playerSession.steamId,
      name: playerSession.name,
      joinedAt: playerSession.joinedAt,
    })
    .from(playerSession)
    .where(
      and(eq(playerSession.serverId, serverId), isNull(playerSession.leftAt))
    )
    .orderBy(playerSession.name)
  // the last public address on any of the community's servers
  const ips = await db
    .selectDistinctOn([playerSession.steamId], {
      steamId: playerSession.steamId,
      ip: playerSession.ip,
    })
    .from(playerSession)
    .where(
      and(
        inArray(
          playerSession.steamId,
          rows.map(({ steamId }) => {
            return steamId
          })
        ),
        inArray(playerSession.serverId, orgServers(db, organizationId)),
        hasPublicIp
      )
    )
    .orderBy(playerSession.steamId, desc(playerSession.joinedAt))
  const ipOf = new Map(
    ips.map(({ steamId, ip }) => {
      return [steamId, ip]
    })
  )
  return {
    items: rows.map((row) => {
      return { ...toWire(row), ip: ipOf.get(row.steamId) ?? null }
    }),
  }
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

// the game snaps a player at y 0 to the ground, so lift from where they stand
const UNSTICK_LIFT = 2.5

export const unstickPlayer: Handler<typeof unstickPlayerSchema> = async (
  request,
  reply
) => {
  const { players } = request.rcon
  const { steamId } = request.params
  // live, because a cached position is stale
  const { x, y, z } = (await players.get(steamId)).location
  await players.teleport(steamId, { x, y: y + UNSTICK_LIFT, z })
  return reply.code(204).send()
}

const SNAPSHOT_KINDS = {
  data: 'playerdata',
  inventory: 'inventory',
  party: 'party',
  'combat-log': 'combatlog',
} as const

const KIND_NAMES = {
  playerdata: 'data',
  inventory: 'inventory',
  party: 'party',
  combatlog: 'combat-log',
} as const

export const listPlayerSnapshots: Handler<
  typeof listPlayerSnapshotsSchema
> = async (request) => {
  const { db } = request.server
  const { serverId, steamId } = request.params
  await assertServer(db, request.member.organizationId, serverId)
  const { items, nextCursor } = await paginate(
    request.query,
    {
      sortColumns: { createdAt: playerSnapshot.createdAt },
      idColumn: playerSnapshot.id,
      where: and(
        eq(playerSnapshot.serverId, serverId),
        eq(playerSnapshot.steamId, steamId),
        eq(playerSnapshot.kind, SNAPSHOT_KINDS[request.query.kind])
      ),
    },
    ({ where, orderBy, limit }) => {
      return db
        .select({
          id: playerSnapshot.id,
          kind: playerSnapshot.kind,
          createdAt: playerSnapshot.createdAt,
          polled: playerSnapshot.polled,
          data: playerSnapshot.data,
        })
        .from(playerSnapshot)
        .where(where)
        .orderBy(...orderBy)
        .limit(limit)
    }
  )
  return {
    items: items.map((item) => {
      // the stored data was written from the typed game reads
      return toWire({
        ...item,
        kind: KIND_NAMES[item.kind],
      }) as z.output<typeof PlayerSnapshot>
    }),
    nextCursor,
  }
}

const CACHE_SECONDS = 60

interface Cached<T> {
  fetchedAt: string
  data: T
}

interface Read<T> {
  serverId: string
  steamId: string
  kind: SnapshotKind
  userId: string
  refresh: boolean
  fetch: () => Promise<T>
}

// A hit returns the cache. A miss or a refresh asks the game, caches the answer
// and keeps a snapshot row when it differs from the last one.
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
  await storeSnapshot(db, serverId, steamId, kind, data, {
    requestedByUserId: userId,
  })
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
