import type {
  CombatLog,
  Inventory,
  PartyList,
  PlayerData,
  Vector3,
} from 'ormod-rcon'
import { z } from 'zod'
import { NoContent, PgText, SteamId } from '../../../../lib/schemas.js'
import { PlayerParams, ServerParams } from '../../schemas.js'

export const KickBody = z.object({ reason: PgText.max(200).optional() })

export const MessageBody = z.object({ message: PgText.min(1).max(500) })

const Position = z.object({
  x: z.number(),
  y: z.number(),
  z: z.number(),
}) satisfies z.ZodType<Vector3>

export const TeleportBody = z.object({
  to: z.union([Position, z.object({ steamId: SteamId })]),
})

export const SnapshotQuery = z.object({
  refresh: z.stringbool().default(false),
})

const PlayerDataFields = z.object({
  steamId: z.string(),
  displayName: z.string(),
  location: Position,
  health: z.number(),
  isDead: z.boolean(),
  xp: z.number(),
  money: z.number(),
  temperature: z.number(),
  food: z.number(),
  maxFood: z.number(),
  water: z.number(),
  maxWater: z.number(),
  skills: z.array(z.string()),
  blueprints: z.array(z.string()),
}) satisfies z.ZodType<PlayerData>

const CombatLogFields = z.object({
  steamId: z.string(),
  lines: z.array(z.string()),
}) satisfies z.ZodType<CombatLog>

const InventoryFields = z.object({
  steamId: z.string(),
  nodes: z.array(
    z.object({
      entityId: z.number(),
      itemId: z.string(),
      parentId: z.number(),
      slot: z.number(),
      tags: z.array(z.object({ key: z.string(), value: z.string() })),
    })
  ),
}) satisfies z.ZodType<Inventory>

const PartyFields = z.object({
  parties: z.array(
    z.object({
      leaderSteamId: z.string(),
      members: z.array(
        z.object({ steamId: z.string(), displayName: z.string() })
      ),
    })
  ),
}) satisfies z.ZodType<PartyList>

const snapshot = <T extends z.ZodType>(data: T) => {
  return z.object({ fetchedAt: z.iso.datetime(), data })
}

export const PlayerDataSnapshot = snapshot(PlayerDataFields)
export const CombatLogSnapshot = snapshot(CombatLogFields)
export const InventorySnapshot = snapshot(InventoryFields)
export const PartySnapshot = snapshot(PartyFields)

export const OnlinePlayers = z.object({
  items: z.array(
    z.object({
      steamId: z.string(),
      name: z.string(),
      ip: z.string().nullable(),
      joinedAt: z.iso.datetime(),
    })
  ),
})

export const listOnlinePlayersSchema = {
  params: ServerParams,
  response: { 200: OnlinePlayers },
}

export const kickPlayerSchema = {
  params: PlayerParams,
  body: KickBody.nullish(),
  response: { 204: NoContent },
}

export const messagePlayerSchema = {
  params: PlayerParams,
  body: MessageBody,
  response: { 204: NoContent },
}

export const teleportPlayerSchema = {
  params: PlayerParams,
  body: TeleportBody,
  response: { 204: NoContent },
}

export const getPlayerDataSchema = {
  params: PlayerParams,
  querystring: SnapshotQuery,
  response: { 200: PlayerDataSnapshot },
}

export const getPlayerCombatLogSchema = {
  params: PlayerParams,
  querystring: SnapshotQuery,
  response: { 200: CombatLogSnapshot },
}

export const getPlayerInventorySchema = {
  params: PlayerParams,
  querystring: SnapshotQuery,
  response: { 200: InventorySnapshot },
}

export const getPlayerPartySchema = {
  params: PlayerParams,
  querystring: SnapshotQuery,
  response: { 200: PartySnapshot },
}
