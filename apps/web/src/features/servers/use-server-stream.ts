import type { Server } from '@ormod/api/schemas/servers'
import type { InfoEvent, StatusEvent } from '@ormod/api/schemas/servers/stream'
import type { QueryClient } from '@tanstack/react-query'
import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import type { Live, ServerInfo } from './queries'
import {
  allServersQueryOptions,
  liveQueryOptions,
  onlinePlayersQueryOptions,
  serverQueryOptions,
} from './queries'

type Status = Server['status']

export type { ServerInfo }

export type LiveEvent =
  | ({ type: 'status' } & StatusEvent)
  | ({ type: 'info' } & InfoEvent)

// the stream sends a server's last info even after it went offline
export const applyLive = (live: Live, event: LiveEvent): Live => {
  const current = live[event.serverId]
  if (event.type === 'status') {
    const online = event.status.state === 'online'
    return {
      ...live,
      [event.serverId]: {
        status: event.status,
        info: online ? (current?.info ?? null) : null,
      },
    }
  }
  if (current?.status && current.status.state !== 'online') return live
  return {
    ...live,
    [event.serverId]: { status: current?.status ?? null, info: event.info },
  }
}

const writeLive = (queryClient: QueryClient, event: LiveEvent): void => {
  queryClient.setQueryData(liveQueryOptions.queryKey, (live) => {
    return applyLive(live ?? {}, event)
  })
}

// the stream has no replay, so whatever changed while it was down is refetched
export const listen = (
  url: string,
  handlers: Record<string, (data: unknown) => void>,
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
  const known = queryClient
    .getQueryData(allServersQueryOptions.queryKey)
    ?.find((server) => {
      return server.id === serverId
    })?.status
  // the stream repeats every status on connect
  if (known?.state === status.state && known.lastError === status.lastError) {
    return
  }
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

// the app's one subscription to every server's status and info
export const useServerStatuses = (): void => {
  const queryClient = useQueryClient()
  useEffect(() => {
    return listen(
      '/api/servers/stream',
      {
        status: (data) => {
          const event = data as StatusEvent
          patchStatus(queryClient, event.serverId, event.status)
          writeLive(queryClient, { type: 'status', ...event })
        },
        info: (data) => {
          writeLive(queryClient, { type: 'info', ...(data as InfoEvent) })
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

const useServerInfo = (serverId: string): ServerInfo | null => {
  const { data } = useQuery({
    ...liveQueryOptions,
    select: (live) => {
      return live[serverId]?.info ?? null
    },
  })
  return data
}

// one server's sessions; its info comes from the app's subscription
export const useServerStream = (serverId: string): ServerInfo | null => {
  const queryClient = useQueryClient()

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
          writeLive(queryClient, { type: 'status', serverId, status })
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

  return useServerInfo(serverId)
}
