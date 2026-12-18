import { IconLink } from '@tabler/icons-react'
import { useInfiniteQuery } from '@tanstack/react-query'
import type { JSX } from 'react'
import type { PagedColumn } from '@/components/data-table/paged-table'
import { PagedTable } from '@/components/data-table/paged-table'
import { NUM } from '@/components/ui/table'
import { When } from '@/components/ui/when'
import { duration } from '@/lib/time'
import { cn } from '@/lib/utils'
import { m } from '@/paraglide/messages.js'
import { PlayerLink } from '../players/player-link'
import type {
  AlertRow,
  AuditKind,
  AuditRow,
  ChatRow,
  DeathRow,
  GapRow,
  LogFilters,
  LogTab,
  TimelineRow,
} from './queries'
import { logQueryOptions } from './queries'

const TIME_CLASS = 'whitespace-normal text-muted [&>span:first-child]:text-fg'

// a phone gets the relative part alone, the full date stays in its tooltip
const TimeCell = ({ iso }: { iso: string }): JSX.Element => {
  return (
    <>
      <When iso={iso} short className="nav:hidden" />
      <When iso={iso} className={cn(TIME_CLASS, 'max-nav:hidden')} />
    </>
  )
}

const time = <T,>(read: (row: T) => string): PagedColumn<T> => {
  return {
    id: 'time',
    header: m.logs_column_time(),
    className: 'w-20 nav:w-52',
    cell: (row) => {
      return <TimeCell iso={read(row)} />
    },
  }
}

const DROP_WIDE = 'max-nav:hidden'

const KIND_LABEL = {
  kick: m.logs_kind_kick,
  ban: m.logs_kind_ban,
  unban: m.logs_kind_unban,
  permission_change: m.logs_kind_permission_change,
  command_executed: m.logs_kind_command_executed,
  setting_change: m.logs_kind_setting_change,
  restart: m.logs_kind_restart,
} satisfies Record<AuditKind, () => string>

export const kindLabel = (kind: AuditKind): string => {
  return KIND_LABEL[kind]()
}

const TIMELINE_LABEL = {
  chat: m.logs_tab_chat,
  death: m.logs_timeline_death,
  anticheat: m.logs_tab_anticheat,
  audit: m.logs_timeline_audit,
  join: m.logs_timeline_join,
  base_auth: m.logs_timeline_base_auth,
  base_clear: m.logs_timeline_base_clear,
  base_raid: m.logs_timeline_base_raid,
} satisfies Record<TimelineRow['kind'], () => string>

const CAUSE_LABEL = {
  socket_drop: m.logs_gap_socket_drop,
  shutdown_event: m.logs_gap_shutdown,
  auth_failed: m.logs_gap_auth_failed,
} satisfies Record<GapRow['cause'], () => string>

interface Props {
  serverId: string
  filters: LogFilters
}

const useLog = <T extends { id: string }>(
  serverId: string,
  tab: LogTab,
  filters: LogFilters
) => {
  return useInfiniteQuery(logQueryOptions<T>(serverId, tab, filters))
}

export const ChatLog = ({ serverId, filters }: Props): JSX.Element => {
  const query = useLog<ChatRow>(serverId, 'chat', filters)
  const columns: PagedColumn<ChatRow>[] = [
    time((row) => {
      return row.occurredAt
    }),
    {
      id: 'name',
      header: m.common_name(),
      className: 'w-44 max-nav:hidden',
      cell: (row) => {
        return (
          <PlayerLink
            serverId={serverId}
            steamId={row.steamId}
            name={row.name}
          />
        )
      },
    },
    {
      id: 'channel',
      header: m.logs_column_channel(),
      className: `${DROP_WIDE} w-28`,
      cell: (row) => {
        return <span className="text-muted">{row.channel}</span>
      },
    },
    {
      id: 'message',
      header: m.logs_column_message(),
      className: 'break-words',
      cell: (row) => {
        return (
          <>
            <span className="mb-0.5 block nav:hidden">
              <PlayerLink
                serverId={serverId}
                steamId={row.steamId}
                name={row.name}
              />
            </span>
            {row.message}
          </>
        )
      },
    },
  ]
  return (
    <PagedTable
      label={m.logs_tab_chat()}
      columns={columns}
      query={query}
      emptyMessage={m.logs_empty_chat()}
    />
  )
}

export const DeathsLog = ({ serverId, filters }: Props): JSX.Element => {
  const query = useLog<DeathRow>(serverId, 'deaths', filters)
  const columns: PagedColumn<DeathRow>[] = [
    time((row) => {
      return row.occurredAt
    }),
    {
      id: 'victim',
      header: m.logs_column_victim(),
      cell: (row) => {
        return (
          <PlayerLink
            serverId={serverId}
            steamId={row.steamId}
            name={row.name ?? undefined}
          />
        )
      },
    },
    {
      id: 'killer',
      header: m.logs_column_killer(),
      cell: (row) => {
        if (row.killerSteamId) {
          return (
            <PlayerLink
              serverId={serverId}
              steamId={row.killerSteamId}
              name={row.killerName ?? undefined}
            />
          )
        }
        return <span className="text-muted">{row.killer}</span>
      },
    },
    {
      id: 'weapon',
      header: m.logs_column_weapon(),
      className: DROP_WIDE,
      cell: (row) => {
        return <span className="text-muted">{row.weapon}</span>
      },
    },
    {
      id: 'cause',
      header: m.logs_column_cause(),
      className: DROP_WIDE,
      cell: (row) => {
        return row.cause
      },
    },
    {
      id: 'distance',
      header: m.logs_column_distance(),
      className: `${NUM} ${DROP_WIDE} w-24`,
      cell: (row) => {
        return row.distance === null ? null : Math.round(row.distance)
      },
    },
    {
      id: 'headshot',
      header: m.logs_column_headshot(),
      className: `${DROP_WIDE} w-28`,
      cell: (row) => {
        return row.headshot ? m.logs_headshot() : null
      },
    },
  ]
  return (
    <PagedTable
      label={m.logs_tab_deaths()}
      columns={columns}
      query={query}
      emptyMessage={m.logs_empty_deaths()}
    />
  )
}

export const AnticheatLog = ({ serverId, filters }: Props): JSX.Element => {
  const query = useLog<AlertRow>(serverId, 'anticheat', filters)
  const columns: PagedColumn<AlertRow>[] = [
    time((row) => {
      return row.occurredAt
    }),
    {
      id: 'player',
      header: m.logs_column_player(),
      cell: (row) => {
        return (
          <PlayerLink
            serverId={serverId}
            steamId={row.steamId}
            name={row.name ?? undefined}
          />
        )
      },
    },
    {
      id: 'violation',
      header: m.logs_column_violation(),
      className: 'break-words',
      cell: (row) => {
        return row.violation
      },
    },
  ]
  return (
    <PagedTable
      label={m.logs_tab_anticheat()}
      columns={columns}
      query={query}
      emptyMessage={m.logs_empty_anticheat()}
    />
  )
}

const auditDetails = (row: AuditRow): string => {
  return [
    row.reason,
    row.permission,
    row.command,
    row.setting && row.value ? `${row.setting} = ${row.value}` : row.setting,
  ]
    .filter((part) => {
      return part
    })
    .join(' · ')
}

export const EventsLog = ({ serverId, filters }: Props): JSX.Element => {
  const query = useLog<AuditRow>(serverId, 'events', filters)
  const columns: PagedColumn<AuditRow>[] = [
    time((row) => {
      return row.occurredAt
    }),
    {
      id: 'kind',
      header: m.logs_column_kind(),
      className: 'w-32 nav:w-44',
      cell: (row) => {
        return (
          <span className="inline-flex items-center gap-1.5">
            {kindLabel(row.kind)}
            {row.auditLogId && (
              <IconLink
                size={14}
                className="text-dim"
                aria-label={m.logs_from_panel()}
                role="img"
              >
                <title>{m.logs_from_panel()}</title>
              </IconLink>
            )}
          </span>
        )
      },
    },
    {
      id: 'player',
      header: m.logs_column_player(),
      className: DROP_WIDE,
      cell: (row) => {
        return row.steamId ? (
          <PlayerLink serverId={serverId} steamId={row.steamId} />
        ) : null
      },
    },
    {
      id: 'details',
      header: m.logs_column_details(),
      className: 'break-words text-muted',
      cell: (row) => {
        return auditDetails(row)
      },
    },
  ]
  return (
    <PagedTable
      label={m.logs_tab_events()}
      columns={columns}
      query={query}
      emptyMessage={m.logs_empty_events()}
    />
  )
}

export const TimelineLog = ({ serverId, filters }: Props): JSX.Element => {
  const query = useLog<TimelineRow>(serverId, 'timeline', filters)
  const columns: PagedColumn<TimelineRow>[] = [
    time((row) => {
      return row.occurredAt
    }),
    {
      id: 'kind',
      header: m.logs_column_kind(),
      className: 'w-32 nav:w-44',
      cell: (row) => {
        return TIMELINE_LABEL[row.kind]()
      },
    },
    {
      id: 'player',
      header: m.logs_column_player(),
      cell: (row) => {
        return row.steamId ? (
          <PlayerLink serverId={serverId} steamId={row.steamId} />
        ) : null
      },
    },
  ]
  return (
    <PagedTable
      label={m.logs_tab_timeline()}
      columns={columns}
      query={query}
      emptyMessage={m.logs_empty_timeline()}
    />
  )
}

export const GapsLog = ({ serverId, filters }: Props): JSX.Element => {
  const query = useLog<GapRow>(serverId, 'gaps', filters)
  const columns: PagedColumn<GapRow>[] = [
    {
      id: 'started',
      header: m.logs_column_started(),
      className: 'w-40 nav:w-52',
      cell: (row) => {
        return <TimeCell iso={row.startedAt} />
      },
    },
    {
      id: 'ended',
      header: m.logs_column_ended(),
      className: DROP_WIDE,
      cell: (row) => {
        return row.endedAt ? (
          <When
            iso={row.endedAt}
            className="text-muted [&>span:first-child]:text-fg"
          />
        ) : (
          <span className="font-medium text-watch">{m.logs_gap_ongoing()}</span>
        )
      },
    },
    {
      id: 'cause',
      header: m.logs_column_cause(),
      cell: (row) => {
        return CAUSE_LABEL[row.cause]()
      },
    },
    {
      id: 'duration',
      header: m.logs_column_duration(),
      className: `${NUM} w-24`,
      cell: (row) => {
        const end = row.endedAt ? new Date(row.endedAt).getTime() : Date.now()
        return (
          <>
            {duration(end - new Date(row.startedAt).getTime())}
            {!row.endedAt && (
              <span className="block text-watch nav:hidden">
                {m.logs_gap_ongoing()}
              </span>
            )}
          </>
        )
      },
    },
  ]
  return (
    <PagedTable
      label={m.logs_tab_gaps()}
      columns={columns}
      query={query}
      emptyMessage={m.logs_empty_gaps()}
    />
  )
}
