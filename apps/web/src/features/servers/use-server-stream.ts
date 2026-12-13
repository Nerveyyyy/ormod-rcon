import type { Server } from '@ormod/api/schemas/servers'
import type { QueryClient } from '@tanstack/react-query'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'
import type { Weather } from './queries'
import {
  allServersQueryOptions,
  onlinePlayersQueryOptions,
  serverQueryOptions,
} from './queries'

type Status = Server['status']

// shortcut: the api exports no type for the info event, so this names only the
// fields the panel reads. Import the api's type once the stream schema has one
export interface ServerInfo {
  version: string
  maxPlayers: number
  players: number
  uptimeMs: number
  fps: number
  frameMs: number
  frameMaxMs: number
  targetFps: number
  day: number
  weather: Weather
}

type Handlers = Record<string, (data: unknown) => void>

// the stream has no replay, so whatever changed while it was down is refetched
export const listen = (
  url: string,
  handlers: Handlers,
  onReconnect: () => void
): (() => void) => {
  const source = new EventSource(url)
  let opened = false
  source.addEventListener('open', () => {
    if (opened) onReconnect()
    opened = true
  })
  for (const [event, handle] of Object.entries(handlers)) {
    source.addEventListener(event, (message) => {
      handle(JSON.parse((message as MessageEvent<string>).data))
    })
  }
  return () => {
    source.close()
  }
}

const patchStatus = (
  queryClient: QueryClient,
  serverId: string,
  status: Status
): void => {
  queryClient.setQueryData(allServersQueryOptions.queryKey, (servers) => {
    return servers?.map((server) => {
      return server.id === serverId ? { ...server, status } : server
    })
  })
  queryClient.setQueryData(serverQueryOptions(serverId).queryKey, (server) => {
    return server && { ...server, status }
  })
  void queryClient.invalidateQueries({
    queryKey: onlinePlayersQueryOptions(serverId).queryKey,
  })
}

// keeps every server's connection state live in the cached lists
export const useServerStatuses = (): void => {
  const queryClient = useQueryClient()
  useEffect(() => {
    return listen(
      '/api/servers/stream',
      {
        status: (data) => {
          const change = data as { serverId: string; status: Status }
          patchStatus(queryClient, change.serverId, change.status)
        },
      },
      () => {
        void queryClient.invalidateQueries({
          queryKey: allServersQueryOptions.queryKey,
        })
      }
    )
  }, [queryClient])
}

// the latest info event, null until the first one arrives or while offline
export const useServerStream = (serverId: string): ServerInfo | null => {
  const queryClient = useQueryClient()
  const [latest, setLatest] = useState<{
    serverId: string
    info: ServerInfo
  } | null>(null)

  useEffect(() => {
    const refetchPlayers = (): void => {
      void queryClient.invalidateQueries({
        queryKey: onlinePlayersQueryOptions(serverId).queryKey,
      })
    }
    return listen(
      `/api/servers/${encodeURIComponent(serverId)}/stream`,
      {
        status: (data) => {
          const status = data as Status
          patchStatus(queryClient, serverId, status)
          if (status.state !== 'online') setLatest(null)
        },
        info: (data) => {
          setLatest({ serverId, info: data as ServerInfo })
        },
        session: refetchPlayers,
      },
      () => {
        refetchPlayers()
        void queryClient.invalidateQueries({
          queryKey: serverQueryOptions(serverId).queryKey,
        })
      }
    )
  }, [queryClient, serverId])

  return latest?.serverId === serverId ? latest.info : null
}
