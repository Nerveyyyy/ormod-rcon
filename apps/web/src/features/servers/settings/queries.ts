import type { ServerSettingsResponse } from '@ormod/api/schemas/servers/_serverId'
import {
  queryOptions,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'
import type { z } from 'zod'
import { api } from '@/lib/api'
import type { Settings } from './model'
import { sameValue } from './model'

type ServerSettings = z.output<typeof ServerSettingsResponse>

const settingsPath = (id: string): string => {
  return `/api/servers/${encodeURIComponent(id)}/settings`
}

// the game applies keys one by one, so a failed save can leave some changed
export class NotApplied extends Error {
  failed: string[]

  constructor(failed: string[], options: ErrorOptions) {
    super('Some settings did not apply', options)
    this.name = 'NotApplied'
    this.failed = failed
  }
}

export const serverSettingsQueryOptions = (id: string, enabled: boolean) => {
  return queryOptions({
    queryKey: ['servers', 'settings', id],
    queryFn: () => {
      return api<ServerSettings>(settingsPath(id))
    },
    enabled,
    retry: false,
    refetchOnWindowFocus: false,
  })
}

export const useSaveServerSettings = (id: string) => {
  const queryClient = useQueryClient()
  const options = serverSettingsQueryOptions(id, true)
  return useMutation({
    mutationFn: async (changes: Settings): Promise<void> => {
      try {
        await api<undefined>(settingsPath(id), { method: 'PUT', body: changes })
      } catch (cause) {
        const fresh = await queryClient
          .fetchQuery({ ...options, staleTime: 0 })
          .catch(() => {
            throw cause
          })
        const failed = Object.keys(changes).filter((key) => {
          const value = changes[key]
          return value === undefined || !sameValue(value, fresh[key] ?? '')
        })
        throw new NotApplied(failed, { cause })
      }
    },
    onSuccess: (_data, changes): Promise<void> => {
      queryClient.setQueryData(options.queryKey, (settings) => {
        return settings ? { ...settings, ...changes } : settings
      })
      return queryClient.invalidateQueries({ queryKey: options.queryKey })
    },
  })
}
