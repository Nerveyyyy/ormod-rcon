import {
  IconArrowDown,
  IconArrowUp,
  IconChevronRight,
} from '@tabler/icons-react'
import { Link } from '@tanstack/react-router'
import type { JSX } from 'react'
import { useRef, useState } from 'react'
import { SearchInput } from '@/components/data-table/search-input'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { SectionHeading } from '@/components/ui/section-heading'
import { StateDot } from '@/components/ui/state-dot'
import { NUM, TABLE, TD, TH, TR } from '@/components/ui/table'
import { STATE_LABEL, STATE_TONE } from '@/features/servers/connection-state'
import { frameHealth } from '@/features/servers/frame-health'
import type { ServerInfo } from '@/features/servers/queries'
import { cn } from '@/lib/utils'
import { m } from '@/paraglide/messages.js'
import type { ServerRow, ServerSort, Settled } from './server-rows'
import { settleRanks, sortRows } from './server-rows'

const SHOWN = 12

export const HEALTH_LABEL = {
  ok: m.overview_health_ok,
  watch: m.overview_health_watch,
  bad: m.overview_health_bad,
} as const

// fine stays quiet so a long list shows only what is off
export const HEALTH_TEXT = {
  ok: 'text-dim',
  watch: 'font-medium text-watch',
  bad: 'font-medium text-bad',
} as const

const ARIA_SORT = {
  name: 'ascending',
  players: 'descending',
  health: 'ascending',
} as const

interface CapacityProps {
  players: number
  max: number | null
}

const Capacity = ({ players, max }: CapacityProps): JSX.Element => {
  return (
    <span className="inline-flex items-center justify-end gap-2.5">
      {max ? (
        <span
          aria-hidden="true"
          className="h-1 w-8 overflow-hidden rounded-[2px] bg-line max-nav:hidden"
        >
          <span
            className="block h-full rounded-[2px] bg-t2"
            style={{ width: `${Math.min(100, (players / max) * 100)}%` }}
          />
        </span>
      ) : null}
      <span>
        {players}
        {max ? <span className="text-[13px] text-dim"> / {max}</span> : null}
      </span>
    </span>
  )
}

const Health = ({
  info,
  fps,
}: {
  info: ServerInfo
  fps: boolean
}): JSX.Element => {
  const health = frameHealth(info.frameMs, info.targetFps)
  return (
    <span title={m.home_server_fps({ fps: Math.round(info.fps) })}>
      {fps && (
        <span className="mr-2 text-[13px] text-dim max-nav:hidden">
          {m.home_server_fps({ fps: Math.round(info.fps) })}
        </span>
      )}
      <span className={HEALTH_TEXT[health]}>{HEALTH_LABEL[health]()}</span>
    </span>
  )
}

interface SortHeadProps {
  by: ServerSort
  sort: ServerSort
  label: string
  onSort: (sort: ServerSort) => void
  className?: string
}

const SortHead = ({
  by,
  sort,
  label,
  onSort,
  className,
}: SortHeadProps): JSX.Element => {
  const active = by === sort
  const Arrow = by === 'name' ? IconArrowUp : IconArrowDown
  return (
    <th
      scope="col"
      aria-sort={active ? ARIA_SORT[by] : undefined}
      className={cn(TH, className)}
    >
      <button
        type="button"
        onClick={() => {
          onSort(by)
        }}
        className={cn(
          'inline-flex items-center gap-1 rounded-sm hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent',
          active && 'text-fg'
        )}
      >
        {label}
        {active && <Arrow size={14} aria-hidden="true" />}
      </button>
    </th>
  )
}

interface Props {
  rows: ServerRow[]
  // many servers: sortable columns, a search and a cap
  dense?: boolean
}

export const ServerList = ({ rows, dense = false }: Props): JSX.Element => {
  const [sort, setSort] = useState<ServerSort>('health')
  const [query, setQuery] = useState('')
  const [all, setAll] = useState(false)
  const [folded, setFolded] = useState(false)
  const needle = query.trim().toLowerCase()
  const matched = needle
    ? rows.filter((row) => {
        return row.name.toLowerCase().includes(needle)
      })
    : rows
  const settled = useRef(new Map<string, Settled>())
  settled.current = settleRanks(settled.current, rows, Date.now())
  const rank = new Map(
    [...settled.current].map(([id, entry]) => {
      return [id, entry.rank]
    })
  )
  // the player order is read once per sort choice and server set
  const idsKey = rows
    .map((row) => {
      return `${row.id}${row.info ? '+' : '-'}`
    })
    .join()
  const frozen = useRef({ key: '', players: new Map<string, number>() })
  if (frozen.current.key !== `${sort}|${idsKey}`) {
    frozen.current = {
      key: `${sort}|${idsKey}`,
      players: new Map(
        rows.map((row) => {
          return [row.id, row.info?.players ?? -1]
        })
      ),
    }
  }
  const { players } = frozen.current
  const sorted = sortRows(matched, sort, { rank, players })
  const running = sorted.filter((row) => {
    return row.state !== 'disabled'
  })
  const disabled = sorted.filter((row) => {
    return row.state === 'disabled'
  })
  const shown = dense && !all ? running.slice(0, SHOWN) : running
  const foldOpen = folded || needle !== ''

  const renderRow = (row: ServerRow): JSX.Element => {
    return (
      <tr key={row.id} className={TR}>
        <td className={cn(TD, 'max-w-0')}>
          <span className="flex min-w-0 items-center gap-2.5">
            <StateDot
              tone={STATE_TONE[row.state]}
              label={STATE_LABEL[row.state]()}
              hideLabel
            />
            <Link
              to="/servers/$serverId"
              params={{ serverId: row.id }}
              className="truncate font-medium hover:underline"
            >
              {row.name}
            </Link>
          </span>
        </td>
        {row.info ? (
          <>
            <td className={cn(TD, NUM, 'overflow-visible')}>
              <Capacity players={row.info.players} max={row.maxPlayers} />
            </td>
            <td className={cn(TD, NUM, 'text-[13.5px]')}>
              <Health info={row.info} fps={dense} />
            </td>
          </>
        ) : (
          <td colSpan={2} className={cn(TD, 'text-right text-[13.5px]')}>
            {row.state === 'online' ? (
              <span className="text-dim">{m.home_server_waiting()}</span>
            ) : (
              <StateDot
                tone={STATE_TONE[row.state]}
                label={STATE_LABEL[row.state]()}
              />
            )}
          </td>
        )}
      </tr>
    )
  }

  return (
    <section aria-labelledby="home-servers">
      <SectionHeading
        id="home-servers"
        title={m.nav_servers()}
        count={rows.length}
      >
        {rows.length > SHOWN && (
          <SearchInput
            value={query}
            onChange={setQuery}
            label={m.home_servers_find()}
            placeholder={m.home_servers_find()}
            className="w-full max-w-60"
          />
        )}
      </SectionHeading>
      {rows.length === 0 ? (
        <EmptyState>{m.servers_empty()}</EmptyState>
      ) : (
        <>
          <table className={cn(TABLE, 'mt-1 table-fixed')}>
            <colgroup>
              <col />
              <col className={dense ? 'w-28 nav:w-36' : 'w-32'} />
              <col className={dense ? 'w-28 nav:w-40' : 'w-24'} />
            </colgroup>
            {dense && (
              <thead>
                <tr>
                  <SortHead
                    by="name"
                    sort={sort}
                    label={m.home_column_server()}
                    onSort={setSort}
                  />
                  <SortHead
                    by="players"
                    sort={sort}
                    label={m.home_column_players()}
                    onSort={setSort}
                    className={NUM}
                  />
                  <SortHead
                    by="health"
                    sort={sort}
                    label={m.home_column_health()}
                    onSort={setSort}
                    className={NUM}
                  />
                </tr>
              </thead>
            )}
            <tbody>
              {shown.map(renderRow)}
              {disabled.length > 0 && (
                <tr className={TR}>
                  <td colSpan={3} className={TD}>
                    <button
                      type="button"
                      aria-expanded={foldOpen}
                      onClick={() => {
                        setFolded(!folded)
                      }}
                      className="flex w-full items-center gap-2 text-[13.5px] text-dim hover:text-fg"
                    >
                      <IconChevronRight
                        size={14}
                        aria-hidden="true"
                        className={cn(
                          'shrink-0 transition-transform duration-150',
                          foldOpen && 'rotate-90'
                        )}
                      />
                      {m.nav_servers_disabled()}
                      <span className="tabular-nums">{disabled.length}</span>
                    </button>
                  </td>
                </tr>
              )}
              {foldOpen && disabled.map(renderRow)}
            </tbody>
          </table>
          {needle && matched.length === 0 && (
            <EmptyState>{m.home_servers_none()}</EmptyState>
          )}
          {dense && running.length > SHOWN && (
            <Button
              variant="plain"
              size="sm"
              className="mt-2 -ml-3"
              onClick={() => {
                setAll(!all)
              }}
            >
              {all
                ? m.home_servers_fewer()
                : m.home_servers_all({ count: running.length })}
            </Button>
          )}
        </>
      )}
    </section>
  )
}
