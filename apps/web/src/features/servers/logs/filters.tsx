import { IconChevronDown, IconClockExclamation } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import type { JSX } from 'react'
import { useCallback } from 'react'
import { SearchInput } from '@/components/data-table/search-input'
import { When } from '@/components/ui/when'
import { isSteamId } from '@/lib/steam-id'
import { m } from '@/paraglide/messages.js'
import type { AuditKind, LogFilters, LogTab } from './queries'
import { AUDIT_KINDS, openGapQueryOptions } from './queries'
import { kindLabel } from './tables'

interface Props {
  tab: LogTab
  filters: LogFilters
  onChange: (next: Partial<LogFilters>) => void
}

const PLAYER_TABS: LogTab[] = [
  'chat',
  'deaths',
  'anticheat',
  'events',
  'timeline',
]

// a Steam ID that is not complete yet leaves the filter as it was
export const steamIdFilter = (text: string): string | undefined | null => {
  const trimmed = text.trim()
  if (trimmed === '') return undefined
  return isSteamId(trimmed) ? trimmed : null
}

export const LogFiltersBar = ({
  tab,
  filters,
  onChange,
}: Props): JSX.Element | null => {
  const onSteamId = useCallback(
    (text: string): void => {
      const steamId = steamIdFilter(text)
      if (steamId !== null) onChange({ steamId })
    },
    [onChange]
  )
  const onQ = useCallback(
    (q: string): void => {
      onChange({ q })
    },
    [onChange]
  )

  if (!PLAYER_TABS.includes(tab)) return null
  return (
    <div className="flex flex-wrap gap-3">
      {PLAYER_TABS.includes(tab) && (
        <SearchInput
          value={filters.steamId ?? ''}
          onChange={onSteamId}
          label={m.logs_filter_steamid()}
          placeholder={m.logs_filter_steamid()}
          className="w-full nav:w-72"
        />
      )}
      {tab === 'chat' && (
        <SearchInput
          value={filters.q ?? ''}
          onChange={onQ}
          label={m.logs_filter_message()}
          placeholder={m.logs_filter_message()}
          className="w-full nav:w-72"
        />
      )}
      {tab === 'events' && (
        <div className="relative w-full nav:w-64">
          <select
            aria-label={m.logs_filter_kind()}
            value={filters.kind ?? ''}
            onChange={(event) => {
              onChange({
                kind: (event.target.value || undefined) as
                  | AuditKind
                  | undefined,
              })
            }}
            className="h-[38px] w-full appearance-none rounded-lg border border-line-2 bg-side pr-9 pl-3 text-[14.5px] text-fg transition-[border-color,box-shadow] duration-150 focus-visible:border-accent focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent)_20%,transparent)] focus-visible:outline-none"
          >
            <option value="">{m.logs_filter_kind_all()}</option>
            {AUDIT_KINDS.map((kind) => {
              return (
                <option key={kind} value={kind}>
                  {kindLabel(kind)}
                </option>
              )
            })}
          </select>
          <IconChevronDown
            size={16}
            aria-hidden="true"
            className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-dim"
          />
        </div>
      )}
    </div>
  )
}

interface GapNoticeProps {
  serverId: string
}

// the logs have a hole while the panel cannot reach the server
export const GapNotice = ({ serverId }: GapNoticeProps): JSX.Element | null => {
  const { data: gap } = useQuery(openGapQueryOptions(serverId))
  if (!gap) return null
  return (
    <p className="flex items-center gap-2 text-sm text-muted">
      <IconClockExclamation
        size={16}
        aria-hidden="true"
        className="shrink-0 text-watch"
      />
      <span>
        {m.logs_gap_notice()} <When iso={gap.startedAt} />
      </span>
    </p>
  )
}
