import type { HeatResponse } from '@ormod/api/schemas/heat'
import type { listMapsSchema, MapFile, WorldMap } from '@ormod/api/schemas/maps'
import type { listServerBasesSchema } from '@ormod/api/schemas/servers/_serverId/bases'
import type { MovementResponse } from '@ormod/api/schemas/servers/_serverId/movement'
import {
  keepPreviousData,
  queryOptions,
  skipToken,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'
import type { z } from 'zod'
import type { PlayerPage } from '@/features/players/queries'
import { api, apiFetch, FILE_TIMEOUT_MS, toApiError } from '@/lib/api'
import type { DeathBy, HeatKind, HeatRange } from './heat'
import { openHeat } from './heat'
import type { Movement } from './movement'
import { mergeMovement, POLL_MS, WINDOW_MS } from './movement'
import { openMap } from './world'

const MAP_KEY = ['map'] as const

// a week of positions takes the database a while
const LONG_TIMEOUT_MS = 60_000
const HOUR_MS = 3_600_000
const RANGE_MS: Record<HeatRange, number> = {
  '1h': HOUR_MS,
  '6h': 6 * HOUR_MS,
  '24h': 24 * HOUR_MS,
  '7d': 7 * 24 * HOUR_MS,
  '30d': 30 * 24 * HOUR_MS,
}
// as long as the api lets the browser keep a heat answer
const HEAT_CACHE_MS = 300_000

const mapPath = (seed: string): string => {
  return `/api/maps/${encodeURIComponent(seed)}`
}

export const mapsQueryOptions = queryOptions({
  queryKey: [...MAP_KEY, 'files'],
  queryFn: async () => {
    const { items } =
      await api<z.output<(typeof listMapsSchema.response)[200]>>('/api/maps')
    return items
  },
})

// kept opened, the base64 it arrives in is dropped
export const worldQueryOptions = (stored: WorldMap | undefined) => {
  return queryOptions({
    queryKey: [...MAP_KEY, 'world', stored?.seed, stored?.uploadedAt],
    queryFn: stored
      ? async () => {
          return openMap(
            await api<MapFile>(`${mapPath(stored.seed)}/file`, {
              timeoutMs: FILE_TIMEOUT_MS,
            })
          )
        }
      : skipToken,
    staleTime: Number.POSITIVE_INFINITY,
    structuralSharing: false,
  })
}

const BASES_POLL_MS = 60_000

export const serverBasesQueryOptions = (serverId: string, enabled: boolean) => {
  return queryOptions({
    queryKey: [...MAP_KEY, 'bases', serverId],
    queryFn: async () => {
      const { items } = await api<
        z.output<(typeof listServerBasesSchema.response)[200]>
      >(`/api/servers/${encodeURIComponent(serverId)}/bases`)
      return items
    },
    enabled,
    refetchInterval: BASES_POLL_MS,
  })
}

export const movementQueryOptions = (serverId: string) => {
  return queryOptions({
    queryKey: [...MAP_KEY, 'movement', serverId],
    queryFn: async ({ client, queryKey }) => {
      const known = client.getQueryData<Movement>(queryKey)
      const last = known?.frames.at(-1)?.at
      const next = await api<MovementResponse>(
        `/api/servers/${encodeURIComponent(serverId)}/movement`,
        { query: { from: last && Math.max(last, Date.now() - WINDOW_MS) } }
      )
      return mergeMovement(known, next, Date.now())
    },
    refetchInterval: POLL_MS,
  })
}

// one window of the past, as it came. Six hours of a full server are large, so
// one that is out of sight goes soon.
export const windowQueryOptions = (
  serverId: string,
  window: { from: number; to: number } | undefined
) => {
  return queryOptions({
    queryKey: [...MAP_KEY, 'window', serverId, window],
    queryFn: window
      ? () => {
          return api<MovementResponse>(
            `/api/servers/${encodeURIComponent(serverId)}/movement`,
            { query: { ...window }, timeoutMs: LONG_TIMEOUT_MS }
          )
        }
      : skipToken,
    staleTime: Number.POSITIVE_INFINITY,
    gcTime: 60_000,
    structuralSharing: false,
  })
}

export interface HeatFilters {
  // every server of the community when left out
  serverIds: string[] | undefined
  kind: HeatKind
  range: HeatRange
  // local days, and when both are set they replace the range
  start: string | undefined
  end: string | undefined
  // only this player
  steamId: string | undefined
  // each player's longest stay is left out, of Time spent only
  hideStays: boolean
  // only these deaths
  by: DeathBy | undefined
}

// Rounded down, so a reload asks for the same url and the browser has it.
export const heatSpan = (
  { range, start, end }: Pick<HeatFilters, 'range' | 'start' | 'end'>,
  now: number
): { from: number; to: number } => {
  const rounded = Math.floor(now / HEAT_CACHE_MS) * HEAT_CACHE_MS
  if (!start || !end) return { from: rounded - RANGE_MS[range], to: rounded }
  const from = Date.parse(`${start}T00:00`)
  const after = new Date(`${end}T00:00`)
  after.setDate(after.getDate() + 1)
  // in the first minutes of today there is no rounded moment inside it yet
  const latest = rounded > from ? rounded : now
  return { from, to: Math.min(after.getTime(), latest) }
}

export const heatQueryOptions = (filters: HeatFilters | undefined) => {
  return queryOptions({
    queryKey: [...MAP_KEY, 'heat', filters],
    queryFn: filters
      ? async () => {
          const { serverIds, kind, steamId, hideStays, by } = filters
          const answer = await api<HeatResponse>('/api/heat', {
            query: {
              kind,
              serverIds,
              ...heatSpan(filters, Date.now()),
              steamId,
              longestStays: kind === 'time' ? !hideStays : undefined,
              by,
            },
            timeoutMs: LONG_TIMEOUT_MS,
          })
          return openHeat(answer, kind)
        }
      : skipToken,
    placeholderData: keepPreviousData,
    staleTime: HEAT_CACHE_MS,
    structuralSharing: false,
  })
}

export const heatPlayersQueryOptions = (q: string) => {
  return queryOptions({
    queryKey: [...MAP_KEY, 'heat-players', q],
    queryFn: () => {
      return api<PlayerPage>('/api/players', { query: { q, limit: 8 } })
    },
  })
}

export const useUploadMap = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: async (file: File) => {
      const res = await apiFetch(
        '/api/maps',
        {
          method: 'PUT',
          headers: { 'content-type': 'application/gzip' },
          body: file,
        },
        FILE_TIMEOUT_MS
      )
      if (!res.ok) throw await toApiError(res)
    },
    onSuccess: (): Promise<void> => {
      return queryClient.invalidateQueries({
        queryKey: mapsQueryOptions.queryKey,
      })
    },
  })
}

export const useDeleteMap = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (seed: string) => {
      return api<undefined>(mapPath(seed), { method: 'DELETE' })
    },
    onSuccess: (): Promise<void> => {
      return queryClient.invalidateQueries({
        queryKey: mapsQueryOptions.queryKey,
      })
    },
  })
}
