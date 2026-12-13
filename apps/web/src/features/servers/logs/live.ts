import type { QueryClient } from '@tanstack/react-query'
import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useSyncExternalStore } from 'react'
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
import { LOGS_KEY, logQueryOptions } from './queries'

// A row from the stream joins the top of a loaded list when the reader asks
// for it. A row the list already holds (the stream and a refetch can both
// deliver it) is left out.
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

// Rows held back for one list, newest first.
export const holdRow = <T extends { id: string }>(held: T[], row: T): T[] => {
  return held.some((item) => {
    return item.id === row.id
  })
    ? held
    : [row, ...held]
}

// The oldest goes in first so the newest ends on top.
export const mergeHeld = <T extends { id: string }>(
  data: LogPages<T> | undefined,
  held: T[]
): LogPages<T> | undefined => {
  return [...held].reverse().reduce((next, row) => {
    return prependRow(next, row)
  }, data)
}

interface Held {
  queryKey: readonly unknown[]
  rows: LiveRow[]
}

const held = new Map<string, Held>()
const watchers = new Set<() => void>()

const notify = (): void => {
  for (const watcher of watchers) watcher()
}

const subscribe = (watcher: () => void): (() => void) => {
  watchers.add(watcher)
  return () => {
    watchers.delete(watcher)
  }
}

const clearHeld = (): void => {
  held.clear()
  notify()
}

export const useHeldCount = (
  serverId: string,
  tab: LogTab,
  filters: LogFilters
): number => {
  const hash = JSON.stringify(logQueryOptions(serverId, tab, filters).queryKey)
  return useSyncExternalStore(subscribe, () => {
    return held.get(hash)?.rows.length ?? 0
  })
}

export const useMergeHeld = (
  serverId: string,
  tab: LogTab,
  filters: LogFilters
): (() => void) => {
  const queryClient = useQueryClient()
  const { queryKey } = logQueryOptions(serverId, tab, filters)
  const hash = JSON.stringify(queryKey)
  return () => {
    const entry = held.get(hash)
    if (!entry) return
    held.delete(hash)
    queryClient.setQueryData(
      queryKey,
      (data: LogPages<{ id: string }> | undefined) => {
        return mergeHeld(data, entry.rows)
      }
    )
    notify()
  }
}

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
    case 'events': {
      const audit = row as AuditRow
      return (
        (!kind || audit.kind === kind) &&
        (!steamId || audit.steamId === steamId)
      )
    }
    case 'gaps':
      return false
  }
}

// The timeline indexes the other logs by the same row id.
const timelineEntry = (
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
    const hash = JSON.stringify(query.queryKey)
    const entry = held.get(hash)
    const rows = holdRow(entry?.rows ?? [], row)
    if (rows === entry?.rows) continue
    held.set(hash, { queryKey: query.queryKey, rows })
    notify()
  }
}

interface SessionEvent {
  id: string
  serverId: string
  steamId: string
  joinedAt: string
  leftAt: string | null
}

// Holds the stream's new rows for the lists that are loaded; the reader merges
// them in. The stream has no replay, so a reconnect refetches whatever it
// missed.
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
    const stop = listen(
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
        clearHeld()
        void queryClient.invalidateQueries({
          queryKey: [...LOGS_KEY, serverId],
        })
      }
    )
    return () => {
      stop()
      clearHeld()
    }
  }, [queryClient, serverId])
}
