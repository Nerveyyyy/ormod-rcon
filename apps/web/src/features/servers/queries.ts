import type {
  CreateServerBody,
  Server,
  ServerPage,
  UpdateServerBody,
} from '@ormod/api/schemas/servers'
import type {
  AnnounceBody,
  TimeBody,
  WeatherBody,
} from '@ormod/api/schemas/servers/_serverId'
import type { MetricsResponse } from '@ormod/api/schemas/servers/_serverId/metrics'
import type {
  MessageBody,
  OnlinePlayers as OnlinePlayersSchema,
} from '@ormod/api/schemas/servers/_serverId/players'
import type { InfoEvent } from '@ormod/api/schemas/servers/stream'
import {
  queryOptions,
  useMutation,
  useQueryClient,
} from '@tanstack/react-query'
import type { z } from 'zod'
import { refreshShownPosition } from '@/features/players/queries'
import { api } from '@/lib/api'

const SERVERS_KEY = ['servers'] as const

export type OnlinePlayer = z.output<typeof OnlinePlayersSchema>['items'][number]
export type Weather = z.output<typeof WeatherBody>['weather']
export type ConnectionState = Server['status']['state']

const serverPath = (id: string): string => {
  return `/api/servers/${encodeURIComponent(id)}`
}

export const serverQueryOptions = (id: string) => {
  return queryOptions({
    queryKey: [...SERVERS_KEY, 'detail', id],
    queryFn: () => {
      return api<Server>(serverPath(id))
    },
  })
}

export const useCreateServer = () => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: CreateServerBody) => {
      return api<Server>('/api/servers', { method: 'POST', body })
    },
    onSuccess: (): Promise<void> => {
      return queryClient.invalidateQueries({ queryKey: SERVERS_KEY })
    },
  })
}

export const useUpdateServer = (id: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (body: UpdateServerBody) => {
      return api<Server>(serverPath(id), { method: 'PATCH', body })
    },
    onSuccess: (): Promise<void> => {
      return queryClient.invalidateQueries({ queryKey: SERVERS_KEY })
    },
  })
}

export const useDeleteServer = (id: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: () => {
      return api<Server>(serverPath(id), { method: 'DELETE' })
    },
    // marks only, an active refetch would 404 on the page being left
    onSuccess: (): Promise<void> => {
      queryClient.setQueryData(allServersQueryOptions.queryKey, (servers) => {
        return servers?.filter((server) => {
          return server.id !== id
        })
      })
      return queryClient.invalidateQueries({
        queryKey: SERVERS_KEY,
        refetchType: 'none',
      })
    },
  })
}

// the sidebar and home need every server, a community has a handful
export const allServersQueryOptions = queryOptions({
  queryKey: [...SERVERS_KEY, 'all'],
  queryFn: async () => {
    const items: Server[] = []
    let cursor: string | undefined
    do {
      const page = await api<ServerPage>('/api/servers', {
        query: { limit: 100, cursor },
      })
      items.push(...page.items)
      cursor = page.nextCursor ?? undefined
    } while (cursor)
    return items
  },
})

export type ServerInfo = InfoEvent['info']

interface LiveServer {
  status: Server['status'] | null
  info: ServerInfo | null
}

export type Live = Record<string, LiveServer>

// every server's last status and info, written only by the streams
export const liveQueryOptions = queryOptions({
  queryKey: ['live-servers'],
  queryFn: (): Live => {
    return {}
  },
  initialData: {},
  staleTime: Number.POSITIVE_INFINITY,
  gcTime: Number.POSITIVE_INFINITY,
})

// sessions come from the database, so asking often costs the game nothing
export const onlinePlayersQueryOptions = (id: string) => {
  return queryOptions({
    queryKey: [...SERVERS_KEY, 'players', id],
    queryFn: async () => {
      const { items } = await api<z.output<typeof OnlinePlayersSchema>>(
        `${serverPath(id)}/players`
      )
      return items
    },
    refetchInterval: 30_000,
  })
}

export type Metric = 'players' | 'frames' | 'save'

export const metricsQueryOptions = (
  id: string,
  metric: Metric,
  rangeMs: number
) => {
  return queryOptions({
    queryKey: [...SERVERS_KEY, 'metrics', id, metric, rangeMs],
    queryFn: () => {
      return api<MetricsResponse>(`${serverPath(id)}/metrics`, {
        query: { metric, from: Date.now() - rangeMs },
      })
    },
    refetchInterval: 60_000,
  })
}

const useServerAction = <B>(id: string, path: string) => {
  return useMutation({
    mutationFn: (body: B) => {
      return api<undefined>(`${serverPath(id)}/${path}`, {
        method: 'POST',
        body,
      })
    },
  })
}

export const useAnnounce = (id: string) => {
  return useServerAction<z.output<typeof AnnounceBody>>(id, 'announcements')
}

export const useSetTime = (id: string) => {
  return useServerAction<z.output<typeof TimeBody>>(id, 'time')
}

export const useSetWeather = (id: string) => {
  return useServerAction<z.output<typeof WeatherBody>>(id, 'weather')
}

export const useRespawnLoot = (id: string) => {
  return useServerAction<undefined>(id, 'loot-respawn')
}

export const useShutdown = (id: string) => {
  return useServerAction<undefined>(id, 'shutdown')
}

const playerPath = (id: string, steamId: string): string => {
  return `${serverPath(id)}/players/${encodeURIComponent(steamId)}`
}

export const useKickPlayer = (id: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ steamId, reason }: { steamId: string; reason?: string }) => {
      return api<undefined>(`${playerPath(id, steamId)}/kick`, {
        method: 'POST',
        body: reason ? { reason } : {},
      })
    },
    onSuccess: (): Promise<void> => {
      return queryClient.invalidateQueries({
        queryKey: onlinePlayersQueryOptions(id).queryKey,
      })
    },
  })
}

export const useMessagePlayer = (id: string) => {
  return useMutation({
    mutationFn: ({
      steamId,
      message,
    }: { steamId: string } & z.output<typeof MessageBody>) => {
      return api<undefined>(`${playerPath(id, steamId)}/message`, {
        method: 'POST',
        body: { message },
      })
    },
  })
}

export type TeleportTarget =
  | { steamId: string }
  | { x: number; y: number; z: number }

export const useTeleportPlayer = (id: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: ({ steamId, to }: { steamId: string; to: TeleportTarget }) => {
      return api<undefined>(`${playerPath(id, steamId)}/teleport`, {
        method: 'POST',
        body: { to },
      })
    },
    onSuccess: (_result, { steamId }): void => {
      void refreshShownPosition(queryClient, id, steamId)
    },
  })
}

export const useUnstickPlayer = (id: string) => {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: (steamId: string) => {
      return api<undefined>(`${playerPath(id, steamId)}/unstick`, {
        method: 'POST',
      })
    },
    onSuccess: (_result, steamId): void => {
      void refreshShownPosition(queryClient, id, steamId)
    },
  })
}
