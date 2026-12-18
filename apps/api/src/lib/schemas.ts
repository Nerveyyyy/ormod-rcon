import type { ServerInfo } from 'ormod-rcon'
import { STEAM_ID } from 'ormod-rcon'
import { z } from 'zod'

export const HOUR_MS = 3_600_000
export const DAY_MS = 24 * HOUR_MS

// postgres rejects a NUL in text, so a stored or compared string refuses one
export const PgText = z.string().refine((value) => {
  return !value.includes('\0')
})

export const SteamId = z.string().regex(STEAM_ID, 'not a SteamID64')

export const NoContent = z.undefined()

export const PlayerFlag = z.enum([
  'game_bans',
  'shared_ip_with_banned',
  'shared_base_with_banned',
  'anticheat',
  'vpn',
  'new_account',
  'private_profile',
  'watched',
])

export type PlayerFlag = z.output<typeof PlayerFlag>

export const FlagSettings = z.object({
  newAccountDays: z.int().min(1).max(3650).default(30),
  alertCount: z.int().min(1).max(1000).default(3),
  alertWindowDays: z.int().min(1).max(365).default(7),
  // how often the panel snapshots a watched player who is online
  watchIntervalMinutes: z.int().min(1).max(1440).default(15),
  // how often the panel saves where everyone is, 0 turns it off
  positionIntervalSeconds: z
    .int()
    .refine((seconds) => {
      return seconds === 0 || (seconds >= 1 && seconds <= 300)
    })
    .default(10),
})

export type FlagSettings = z.output<typeof FlagSettings>

export const ConnectionStatus = z.object({
  state: z.enum([
    'disabled',
    'connecting',
    'online',
    'retrying',
    'auth_failed',
  ]),
  lastError: z.string().nullable(),
})

export type ConnectionStatus = z.output<typeof ConnectionStatus>

export const INFO_METRICS = [
  'players',
  'connections',
  'fps',
  'frameMs',
  'frameMaxMs',
  'memory',
  'monoHeap',
  'totalAllocated',
  'gcCount',
  'entities',
  'networkObjects',
  'robots',
  'vehicles',
] as const satisfies readonly (keyof ServerInfo)[]

export const METRICS = ['frames', 'cpu', 'save', ...INFO_METRICS] as const

interface ListQueryOptions<S extends string, F extends z.ZodRawShape> {
  // only NOT NULL columns, a NULL breaks the keyset comparison
  sort: readonly [S, ...S[]]
  defaultSort: NoInfer<S>
  defaultOrder?: 'asc' | 'desc'
  filters: F
}

// q is the free-text search, each resource decides what it matches and a list
// without text to search omits it
export const listQuery = <const S extends string, F extends z.ZodRawShape>({
  sort,
  defaultSort,
  defaultOrder = 'asc',
  filters,
}: ListQueryOptions<S, F>) => {
  return z.object({
    limit: z.coerce.number().int().min(1).max(100).default(50),
    cursor: z.string().max(1024).optional(),
    sort: z.enum(sort).default(defaultSort),
    order: z.enum(['asc', 'desc']).default(defaultOrder),
    q: PgText.trim().max(100).optional(),
    ...filters,
  })
}

export const Page = <T extends z.ZodType>(item: T) => {
  return z.object({
    items: z.array(item),
    nextCursor: z.string().nullable(),
  })
}
