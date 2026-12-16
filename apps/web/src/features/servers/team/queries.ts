import type {
  AdminBody,
  AdminsResponse,
} from '@ormod/api/schemas/servers/_serverId/admins'
import type { WhitelistResponse } from '@ormod/api/schemas/servers/_serverId/whitelist'
import {
  queryOptions,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'
import type { z } from 'zod'
import { api } from '@/lib/api'

export const TEAM_KEY = ['servers', 'team'] as const

export type Admin = z.output<typeof AdminsResponse>['admins'][number]
export type Permission = Admin['permission']

export const PERMISSIONS = [
  'operator',
  'admin',
  'server',
] as const satisfies readonly Permission[]

const path = (id: string, resource: string): string => {
  return `/api/servers/${encodeURIComponent(id)}/${resource}`
}

// Both lists come from the game, so they are asked for only while it is
// connected.
export const adminsQueryOptions = (id: string, connected: boolean) => {
  return queryOptions({
    queryKey: [...TEAM_KEY, id, 'admins'],
    queryFn: async () => {
      const { admins } = await api<z.output<typeof AdminsResponse>>(
        path(id, 'admins')
      )
      return admins
    },
    enabled: connected,
  })
}

export const whitelistQueryOptions = (id: string, connected: boolean) => {
  return queryOptions({
    queryKey: [...TEAM_KEY, id, 'whitelist'],
    queryFn: async () => {
      const { whitelist } = await api<z.output<typeof WhitelistResponse>>(
        path(id, 'whitelist')
      )
      return whitelist
    },
    enabled: connected,
  })
}

export const useSetAdmin = (id: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: z.output<typeof AdminBody>) => {
      return api<undefined>(path(id, 'admins'), { method: 'POST', body })
    },
    onSuccess: (): Promise<void> => {
      return queryClient.invalidateQueries({
        queryKey: adminsQueryOptions(id, true).queryKey,
      })
    },
  })
}

export const useRemoveAdmin = (id: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (steamId: string) => {
      return api<undefined>(path(id, `admins/${encodeURIComponent(steamId)}`), {
        method: 'DELETE',
      })
    },
    onSuccess: (): Promise<void> => {
      return queryClient.invalidateQueries({
        queryKey: adminsQueryOptions(id, true).queryKey,
      })
    },
  })
}

export const useAddToWhitelist = (id: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (steamId: string) => {
      return api<undefined>(path(id, 'whitelist'), {
        method: 'POST',
        body: { steamId },
      })
    },
    onSuccess: (): Promise<void> => {
      return queryClient.invalidateQueries({
        queryKey: whitelistQueryOptions(id, true).queryKey,
      })
    },
  })
}

export const useRemoveFromWhitelist = (id: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (steamId: string) => {
      return api<undefined>(
        path(id, `whitelist/${encodeURIComponent(steamId)}`),
        { method: 'DELETE' }
      )
    },
    onSuccess: (): Promise<void> => {
      return queryClient.invalidateQueries({
        queryKey: whitelistQueryOptions(id, true).queryKey,
      })
    },
  })
}
