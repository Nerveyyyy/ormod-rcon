import type { CombatLog, Inventory, PlayerData, Vector3 } from 'ormod-rcon'
import { z } from 'zod'
import { listQuery, NoContent, Page, PgText, SteamId } from '#lib/schemas.js'
import { PlayerParams, ServerParams } from '#routes/servers/schemas.js'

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

const snapshot = <T extends z.ZodType>(data: T) => {
  return z.object({ fetchedAt: z.iso.datetime(), data })
}

export const PlayerDataSnapshot = snapshot(PlayerDataFields)
export const CombatLogSnapshot = snapshot(CombatLogFields)
export const InventorySnapshot = snapshot(InventoryFields)

export const ListPlayerSnapshotsQuery = listQuery({
  sort: ['createdAt'],
  defaultSort: 'createdAt',
  defaultOrder: 'desc',
  filters: { kind: z.enum(['data', 'inventory', 'combat-log']) },
}).omit({ q: true })

const historyEntry = <K extends string, T extends z.ZodType>(
  kind: K,
  data: T
) => {
  return z.object({
    id: z.string(),
    kind: z.literal(kind),
    createdAt: z.iso.datetime(),
    polled: z.boolean(),
    data,
  })
}

export const PlayerSnapshot = z.discriminatedUnion('kind', [
  historyEntry('data', PlayerDataFields),
  historyEntry('inventory', InventoryFields),
  historyEntry('combat-log', CombatLogFields),
])

export const PlayerSnapshotPage = Page(PlayerSnapshot)

export const PlayerTeam = z.object({
  id: z.string(),
  teamId: z.string(),
  leaderSteamId: z.string(),
  joinedAt: z.iso.datetime(),
  leftAt: z.iso.datetime().nullable(),
  disbandedAt: z.iso.datetime().nullable(),
  inferred: z.boolean(),
  members: z.array(
    z.object({
      id: z.string(),
      steamId: z.string(),
      name: z.string(),
      joinedAt: z.iso.datetime(),
      leftAt: z.iso.datetime().nullable(),
      inferred: z.boolean(),
    })
  ),
})

export const PlayerTeamPage = Page(PlayerTeam)

export const ListPlayerTeamsQuery = listQuery({
  sort: ['joinedAt'],
  defaultSort: 'joinedAt',
  defaultOrder: 'desc',
  filters: {},
}).omit({ q: true })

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

export const unstickPlayerSchema = {
  params: PlayerParams,
  response: { 204: NoContent },
}

export const listPlayerSnapshotsSchema = {
  params: PlayerParams,
  querystring: ListPlayerSnapshotsQuery,
  response: { 200: PlayerSnapshotPage },
}

export const listPlayerTeamsSchema = {
  params: PlayerParams,
  querystring: ListPlayerTeamsQuery,
  response: { 200: PlayerTeamPage },
}
