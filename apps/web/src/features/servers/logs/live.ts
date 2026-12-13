import type { QueryClient } from '@tanstack/react-query'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect } from 'react'
import { listen } from '../use-server-stream'
import type {
  AlertRow,
  AuditRow,
  ChatRow,
  DeathRow,
  LogFilters,
  LogPages,
  LogTab,
  TimelineRow,
} from './queries'
import { LOGS_KEY } from './queries'

// A row from the stream joins the top of a loaded list. A row the list
// already holds (the stream and a refetch can both deliver it) is left out.
export const prependRow = <T extends { id: string }>(
  data: LogPages<T> | undefined,
  row: T
): LogPages<T> | undefined => {
  if (!data) return data
  const [first, ...rest] = data.pages
  if (!first) return data
  const known = data.pages.some((page) => {
    return page.items.some((item) => {
      return item.id === row.id
    })
  })
  if (known) return data
  return {
    ...data,
    pages: [{ ...first, items: [row, ...first.items] }, ...rest],
  }
}

type LiveRow = ChatRow | DeathRow | AlertRow | AuditRow | TimelineRow

// whether a row would be in the list the filters ask for
export const passesFilters = (
  tab: LogTab,
  filters: LogFilters,
  row: LiveRow
): boolean => {
  const { steamId, q, kind } = filters
  switch (tab) {
    case 'chat': {
      const chat = row as ChatRow
      return (
        (!steamId || chat.steamId === steamId) &&
        (!q || chat.message.toLowerCase().includes(q.toLowerCase()))
      )
    }
    case 'deaths': {
      const death = row as DeathRow
      return (
        !steamId || death.steamId === steamId || death.killerSteamId === steamId
      )
    }
    case 'anticheat':
    case 'timeline':
      return !steamId || (row as AlertRow | TimelineRow).steamId === steamId
    case 'events':
      return !kind || (row as AuditRow).kind === kind
    case 'gaps':
      return false
  }
}

// The timeline indexes the other logs by the same row id.
export const timelineEntry = (
  kind: TimelineRow['kind'],
  row: {
    id: string
    serverId: string
    occurredAt: string
    steamId: string | null
  }
): TimelineRow => {
  return {
    id: row.id,
    serverId: row.serverId,
    occurredAt: row.occurredAt,
    kind,
    steamId: row.steamId,
  }
}

const deliver = (
  queryClient: QueryClient,
  serverId: string,
  tab: LogTab,
  row: LiveRow
): void => {
  const queries = queryClient.getQueryCache().findAll({
    queryKey: [...LOGS_KEY, serverId, tab],
  })
  for (const query of queries) {
    const filters = query.queryKey[4] as LogFilters
    if (!passesFilters(tab, filters, row)) continue
    queryClient.setQueryData(
      query.queryKey,
      (data: LogPages<LiveRow> | undefined) => {
        return prependRow(data, row)
      }
    )
  }
}

interface SessionEvent {
  id: string
  serverId: string
  steamId: string
  joinedAt: string
  leftAt: string | null
}

// Puts the stream's new rows on the lists that are loaded, newest first. The
// stream has no replay, so a reconnect refetches whatever it missed.
export const useLogStream = (serverId: string): void => {
  const queryClient = useQueryClient()
  useEffect(() => {
    const logRow = <T extends LiveRow & { occurredAt: string }>(
      tab: LogTab,
      timelineKind: TimelineRow['kind']
    ) => {
      return (data: unknown): void => {
        const row = data as T & { steamId: string | null; serverId: string }
        deliver(queryClient, serverId, tab, row)
        deliver(
          queryClient,
          serverId,
          'timeline',
          timelineEntry(timelineKind, row)
        )
      }
    }
    return listen(
      `/api/servers/${encodeURIComponent(serverId)}/stream`,
      {
        chat: logRow('chat', 'chat'),
        death: logRow('deaths', 'death'),
        anticheat: logRow('anticheat', 'anticheat'),
        game_audit: logRow('events', 'audit'),
        session: (data) => {
          const session = data as SessionEvent
          if (session.leftAt) return
          deliver(
            queryClient,
            serverId,
            'timeline',
            timelineEntry('join', {
              id: session.id,
              serverId: session.serverId,
              occurredAt: session.joinedAt,
              steamId: session.steamId,
            })
          )
        },
      },
      () => {
        void queryClient.invalidateQueries({
          queryKey: [...LOGS_KEY, serverId],
        })
      }
    )
  }, [queryClient, serverId])
}
