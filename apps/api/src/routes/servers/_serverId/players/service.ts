import { playerSnapshot } from '@ormod/database'
import type { FastifyInstance } from 'fastify'
import type { z } from 'zod'
import type { Handler } from '../../../../app.js'
import type {
  CombatLogSnapshot,
  InventorySnapshot,
  KickBody,
  MessageBody,
  PartySnapshot,
  PlayerDataSnapshot,
  PlayerParams,
  SnapshotQuery,
  TeleportBody,
} from './schemas.js'

type NoContent = { 204: z.ZodUndefined }

export const kickPlayer: Handler<{
  params: typeof PlayerParams
  body: z.ZodOptional<z.ZodNullable<typeof KickBody>>
  response: NoContent
}> = async (request, reply) => {
  await request.rcon.players.kick(request.params.steamId, request.body?.reason)
  return reply.code(204).send()
}

export const messagePlayer: Handler<{
  params: typeof PlayerParams
  body: typeof MessageBody
  response: NoContent
}> = async (request, reply) => {
  await request.rcon.players.message(
    request.params.steamId,
    request.body.message
  )
  return reply.code(204).send()
}

export const teleportPlayer: Handler<{
  params: typeof PlayerParams
  body: typeof TeleportBody
  response: NoContent
}> = async (request, reply) => {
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
  fastify: FastifyInstance,
  read: Read<T>
): Promise<Cached<T>> => {
  const { serverId, steamId, kind, userId, refresh } = read
  const key = `snapshot:${serverId}:${kind}:${steamId}`
  const hit = refresh ? null : await fastify.redis.get(key)
  if (hit) return JSON.parse(hit) as Cached<T>

  const data = await read.fetch()
  const fresh = { fetchedAt: new Date().toISOString(), data }
  await fastify.redis.set(key, JSON.stringify(fresh), 'EX', CACHE_SECONDS)
  if (!refresh) {
    await fastify.db
      .insert(playerSnapshot)
      .values({ serverId, steamId, kind, data, requestedByUserId: userId })
  }
  return fresh
}

export const getPlayerData: Handler<{
  params: typeof PlayerParams
  querystring: typeof SnapshotQuery
  response: { 200: typeof PlayerDataSnapshot }
}> = async (request) => {
  const { players } = request.rcon
  const { serverId, steamId } = request.params
  return readOnDemand(request.server, {
    serverId,
    steamId,
    kind: 'playerdata',
    userId: request.user!.id,
    refresh: request.query.refresh,
    fetch: () => {
      return players.get(steamId)
    },
  })
}

export const getPlayerCombatLog: Handler<{
  params: typeof PlayerParams
  querystring: typeof SnapshotQuery
  response: { 200: typeof CombatLogSnapshot }
}> = async (request) => {
  const { players } = request.rcon
  const { serverId, steamId } = request.params
  return readOnDemand(request.server, {
    serverId,
    steamId,
    kind: 'combatlog',
    userId: request.user!.id,
    refresh: request.query.refresh,
    fetch: () => {
      return players.combatLog(steamId)
    },
  })
}

export const getPlayerInventory: Handler<{
  params: typeof PlayerParams
  querystring: typeof SnapshotQuery
  response: { 200: typeof InventorySnapshot }
}> = async (request) => {
  const { players } = request.rcon
  const { serverId, steamId } = request.params
  return readOnDemand(request.server, {
    serverId,
    steamId,
    kind: 'inventory',
    userId: request.user!.id,
    refresh: request.query.refresh,
    fetch: () => {
      return players.inventory(steamId)
    },
  })
}

export const getPlayerParty: Handler<{
  params: typeof PlayerParams
  querystring: typeof SnapshotQuery
  response: { 200: typeof PartySnapshot }
}> = async (request) => {
  const { players } = request.rcon
  const { serverId, steamId } = request.params
  return readOnDemand(request.server, {
    serverId,
    steamId,
    kind: 'party',
    userId: request.user!.id,
    refresh: request.query.refresh,
    fetch: () => {
      return players.party(steamId)
    },
  })
}
