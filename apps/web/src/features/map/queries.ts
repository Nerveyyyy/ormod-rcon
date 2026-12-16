import type { listMapsSchema, MapFile, WorldMap } from '@ormod/api/schemas/maps'
import type { MovementResponse } from '@ormod/api/schemas/servers/_serverId/movement'
import {
  queryOptions,
  skipToken,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'
import type { z } from 'zod'
import { api, apiFetch, FILE_TIMEOUT_MS, toApiError } from '@/lib/api'
import type { Movement } from './movement'
import { mergeMovement, POLL_MS, WINDOW_MS } from './movement'
import { openMap } from './world'

const MAP_KEY = ['map'] as const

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
