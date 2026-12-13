import type { Server } from '@ormod/api/schemas/servers'
import type { JSX } from 'react'
import { useCallback } from 'react'
import { SearchInput } from '@/components/data-table/search-input'
import { FilterChip } from '@/components/ui/chip'
import { shortSteamId } from '@/components/ui/steam-id'
import { ServerFilter } from '@/features/players/server-filter'
import { m } from '@/paraglide/messages.js'
import type { BansSearch } from './search'

interface Props {
  search: BansSearch
  servers: Server[]
  onChange: (patch: Partial<BansSearch>) => void
}

export const BanFilters = ({
  search,
  servers,
  onChange,
}: Props): JSX.Element => {
  const onSearch = useCallback(
    (q: string) => {
      onChange({ q })
    },
    [onChange]
  )
  const states = [
    { value: undefined, label: m.bans_filter_all() },
    { value: true, label: m.players_ban_active() },
    { value: false, label: m.players_ban_lifted() },
  ]
  const sources = [
    { value: 'panel', label: m.bans_source_panel() },
    { value: 'game', label: m.bans_source_game() },
  ] as const

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <SearchInput
          value={search.q}
          onChange={onSearch}
          label={m.bans_search()}
          placeholder={m.bans_search_placeholder()}
          className="w-full nav:w-[340px]"
        />
        {servers.length > 1 && (
          <ServerFilter
            servers={servers}
            value={search.serverId}
            onChange={(serverId) => {
              onChange({ serverId })
            }}
          />
        )}
      </div>
      <fieldset className="-mx-5 flex gap-1.5 overflow-x-auto px-5 pb-1 [scrollbar-width:none] nav:mx-0 nav:flex-wrap nav:overflow-visible nav:px-0">
        <legend className="sr-only">{m.players_filters_label()}</legend>
        {states.map((state) => {
          return (
            <FilterChip
              key={state.label}
              active={search.active === state.value}
              className="shrink-0"
              onClick={() => {
                onChange({ active: state.value })
              }}
            >
              {state.label}
            </FilterChip>
          )
        })}
        <span aria-hidden="true" className="mx-1 w-px shrink-0 bg-line" />
        {sources.map((source) => {
          const active = search.source === source.value
          return (
            <FilterChip
              key={source.value}
              active={active}
              className="shrink-0"
              onClick={() => {
                onChange({ source: active ? undefined : source.value })
              }}
            >
              {source.label}
            </FilterChip>
          )
        })}
        {search.steamId && (
          <>
            <span aria-hidden="true" className="mx-1 w-px shrink-0 bg-line" />
            <FilterChip
              active
              className="shrink-0 font-mono"
              onClick={() => {
                onChange({ steamId: undefined })
              }}
            >
              {m.bans_filter_player({ steamId: shortSteamId(search.steamId) })}
            </FilterChip>
          </>
        )}
      </fieldset>
    </div>
  )
}
