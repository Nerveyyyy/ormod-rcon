import { IconChevronDown, IconRefresh } from '@tabler/icons-react'
import { useInfiniteQuery, useQueries, useQuery } from '@tanstack/react-query'
import type { JSX, ReactNode } from 'react'
import { useMemo, useState } from 'react'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { FormError } from '@/components/ui/form-error'
import { StateDot } from '@/components/ui/state-dot'
import { When } from '@/components/ui/when'
import { useAccess } from '@/features/auth/permissions'
import { errorMessage } from '@/lib/errors'
import { cn } from '@/lib/utils'
import { m } from '@/paraglide/messages.js'
import type { PlayerProfile, SnapshotKind, Snapshots } from '../queries'
import {
  snapshotHistoryQueryOptions,
  snapshotQueryOptions,
  useRefreshSnapshot,
} from '../queries'
import type { SnapshotEntry } from '../snapshot-entries'
import { snapshotEntries } from '../snapshot-entries'

const KINDS: SnapshotKind[] = ['data', 'inventory', 'party', 'combat-log']

export interface SnapshotScope {
  steamId: string
  serverId: string
  // on that server now, so the game can answer
  online: boolean
  // every server the player has been on and the caller can read
  servers: { id: string; name: string }[]
  onServerChange: (serverId: string) => void
}

// The server the snapshots come from: the one the player is on, else the one
// of the latest session, unless the caller picked another.
export const useSnapshotScope = (
  profile: PlayerProfile
): SnapshotScope | null => {
  const access = useAccess()
  const [picked, setPicked] = useState<string | null>(null)
  const servers = new Map<string, string>()
  const open = profile.sessions.filter((session) => {
    return session.leftAt === null
  })
  for (const session of [...open, ...profile.sessions]) {
    if (access.can(session.serverId, { server: ['read'] })) {
      servers.set(session.serverId, session.serverName)
    }
  }
  const [latest] = servers.keys()
  const serverId = picked ?? latest
  const online =
    serverId !== undefined && profile.onlineServerIds.includes(serverId)

  // every tab is ready by the time it is opened
  useQueries({
    queries: KINDS.map((kind) => {
      return {
        ...snapshotQueryOptions(serverId ?? '', profile.steamId, kind),
        enabled: online,
      }
    }),
  })

  if (serverId === undefined) return null
  return {
    steamId: profile.steamId,
    serverId,
    online,
    servers: [...servers].map(([id, name]) => {
      return { id, name }
    }),
    onServerChange: setPicked,
  }
}

interface SnapshotHistory<K extends SnapshotKind> {
  // newest first
  entries: SnapshotEntry<Snapshots[K]['data']>[]
  pending: boolean
  reading: boolean
  error: Error | null
  refresh: () => void
  hasOlder: boolean
  loadingOlder: boolean
  loadOlder: () => void
}

// what the database holds, with the live read on top once it is in
export const useSnapshots = <K extends SnapshotKind>(
  { serverId, steamId, online }: SnapshotScope,
  kind: K
): SnapshotHistory<K> => {
  const live = useQuery({
    ...snapshotQueryOptions(serverId, steamId, kind),
    enabled: online,
  })
  const history = useInfiniteQuery(
    snapshotHistoryQueryOptions(serverId, steamId, kind)
  )
  const refresh = useRefreshSnapshot(serverId, steamId, kind)
  const entries = useMemo(() => {
    const rows = (history.data?.pages ?? []).flatMap((page) => {
      return page.items
    })
    return snapshotEntries<Snapshots[K]['data']>(
      online ? live.data : undefined,
      rows
    )
  }, [history.data, live.data, online])

  return {
    entries,
    pending: history.isPending || live.isFetching,
    reading: live.isFetching || refresh.isPending,
    error: refresh.error ?? live.error ?? history.error,
    refresh: () => {
      refresh.mutate()
    },
    hasOlder: history.hasNextPage,
    loadingOlder: history.isFetchingNextPage,
    loadOlder: () => {
      void history.fetchNextPage()
    },
  }
}

interface SelectProps {
  label: string
  value: string
  options: { value: string; label: string }[]
  onChange: (value: string) => void
  hideLabel?: boolean
}

export const InlineSelect = ({
  label,
  value,
  options,
  onChange,
  hideLabel = false,
}: SelectProps): JSX.Element => {
  return (
    <label className="inline-flex min-w-0 items-center gap-2 text-[13.5px] text-muted">
      <span className={cn('whitespace-nowrap', hideLabel && 'sr-only')}>
        {label}
      </span>
      <span className="relative min-w-0">
        <select
          value={value}
          onChange={(event) => {
            onChange(event.target.value)
          }}
          className="h-[34px] max-w-[220px] appearance-none truncate rounded-lg border border-line-2 bg-side pr-8 pl-3 text-sm text-fg transition-[border-color] duration-150 focus-visible:border-accent focus-visible:outline-none"
        >
          {options.map((option) => {
            return (
              <option key={option.value} value={option.value}>
                {option.label}
              </option>
            )
          })}
        </select>
        <IconChevronDown
          size={16}
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-2.5 -translate-y-1/2 text-dim"
        />
      </span>
    </label>
  )
}

interface BarProps {
  scope: SnapshotScope
  history: Pick<
    SnapshotHistory<SnapshotKind>,
    'reading' | 'refresh' | 'error' | 'pending'
  >
  // when the snapshot on show was taken
  takenAt?: string
  children?: ReactNode
}

// when this was true, how to ask again, and which server it came from
export const SnapshotBar = ({
  scope,
  history,
  takenAt,
  children,
}: BarProps): JSX.Element => {
  return (
    <div className="space-y-2">
      <div className="flex min-h-[34px] flex-wrap items-center gap-x-4 gap-y-2 text-[13.5px] text-muted">
        <span className="mr-auto flex flex-wrap items-center gap-x-4">
          {!scope.online && (
            <StateDot tone="offline" label={m.players_snapshot_offline()} />
          )}
          {takenAt && (
            <span>
              {scope.online
                ? m.players_snapshot_fetched()
                : m.players_snapshot_stored()}{' '}
              <When iso={takenAt} />
            </span>
          )}
          {history.reading && (
            <span className="text-dim">{m.players_snapshot_asking()}</span>
          )}
        </span>
        <span className="flex flex-wrap items-center gap-2 empty:hidden max-nav:order-last max-nav:w-full">
          {children}
          {scope.servers.length > 1 && (
            <InlineSelect
              label={m.players_snapshot_server()}
              hideLabel
              value={scope.serverId}
              options={scope.servers.map((server) => {
                return { value: server.id, label: server.name }
              })}
              onChange={scope.onServerChange}
            />
          )}
        </span>
        {scope.online && (
          <Button
            variant="plain"
            size="sm"
            className="nav:-ml-2"
            disabled={history.reading}
            onClick={history.refresh}
          >
            <IconRefresh aria-hidden="true" />
            {m.players_snapshot_refresh()}
          </Button>
        )}
      </div>
      {history.error && <FormError>{errorMessage(history.error)}</FormError>}
      {!takenAt && !history.pending && (
        <EmptyState>{m.players_snapshot_none()}</EmptyState>
      )}
    </div>
  )
}
