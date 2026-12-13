import type {
  AnticheatAlert,
  ChatMessage,
  ConnectionGap,
  Death,
  GameAuditEntry,
  TimelineEntry,
} from '@ormod/api/schemas/servers/_serverId/logs'
import type { InfiniteData } from '@tanstack/react-query'
import { infiniteQueryOptions, queryOptions } from '@tanstack/react-query'
import type { z } from 'zod'
import { api } from '@/lib/api'

export type ChatRow = z.output<typeof ChatMessage>
export type DeathRow = z.output<typeof Death>
export type AlertRow = z.output<typeof AnticheatAlert>
export type AuditRow = z.output<typeof GameAuditEntry>
export type TimelineRow = z.output<typeof TimelineEntry>
export type GapRow = z.output<typeof ConnectionGap>
export type AuditKind = AuditRow['kind']

export const LOG_TABS = [
  'chat',
  'deaths',
  'anticheat',
  'events',
  'timeline',
  'gaps',
] as const
export type LogTab = (typeof LOG_TABS)[number]

export const AUDIT_KINDS = [
  'kick',
  'ban',
  'unban',
  'permission_change',
  'command_executed',
  'setting_change',
  'restart',
] as const satisfies readonly AuditKind[]

export interface LogFilters {
  steamId?: string
  q?: string
  kind?: AuditKind
}

export const LOGS_KEY = ['servers', 'logs'] as const

const PATH: Record<LogTab, string> = {
  chat: 'chat',
  deaths: 'deaths',
  anticheat: 'alerts',
  events: 'game-audit',
  timeline: 'timeline',
  gaps: 'gaps',
}

// Only the filters a tab's route takes. The event log has no player filter,
// and q is the chat's alone.
export const filtersFor = (tab: LogTab, filters: LogFilters): LogFilters => {
  switch (tab) {
    case 'chat':
      return { steamId: filters.steamId, q: filters.q || undefined }
    case 'deaths':
    case 'anticheat':
    case 'timeline':
      return { steamId: filters.steamId }
    case 'events':
      return { kind: filters.kind }
    case 'gaps':
      return {}
  }
}

export type LogPages<T> = InfiniteData<{
  items: T[]
  nextCursor: string | null
}>

export const logQueryOptions = <T extends { id: string }>(
  serverId: string,
  tab: LogTab,
  filters: LogFilters
) => {
  const applied = filtersFor(tab, filters)
  return infiniteQueryOptions({
    queryKey: [...LOGS_KEY, serverId, tab, applied],
    queryFn: ({ pageParam }) => {
      return api<{ items: T[]; nextCursor: string | null }>(
        `/api/servers/${encodeURIComponent(serverId)}/logs/${PATH[tab]}`,
        { query: { limit: 50, cursor: pageParam, ...applied } }
      )
    },
    initialPageParam: undefined as string | undefined,
    getNextPageParam: (last) => {
      return last.nextCursor ?? undefined
    },
  })
}

// the newest gap is open while the panel cannot see the server
export const openGapQueryOptions = (serverId: string) => {
  return queryOptions({
    queryKey: [...LOGS_KEY, serverId, 'open-gap'],
    queryFn: async () => {
      const page = await api<{ items: GapRow[] }>(
        `/api/servers/${encodeURIComponent(serverId)}/logs/gaps`,
        { query: { limit: 1 } }
      )
      const [latest] = page.items
      return latest?.endedAt === null ? latest : null
    },
    refetchInterval: 60_000,
  })
}
