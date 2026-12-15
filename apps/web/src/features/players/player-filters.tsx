import type { Server } from '@ormod/api/schemas/servers'
import { IconArrowsSort } from '@tabler/icons-react'
import type { JSX } from 'react'
import { useCallback } from 'react'
import { SearchInput } from '@/components/data-table/search-input'
import { FilterChip } from '@/components/ui/chip'
import { Menu } from '@/components/ui/menu'
import { m } from '@/paraglide/messages.js'
import { FlagIcon, flagLabel } from './flags'
import type { PlayersSearch } from './search'
import { PLAYER_FLAGS } from './search'
import { ServerFilter } from './server-filter'

const SORTS = [
  { sort: 'lastSeenAt', order: 'desc', label: m.players_column_last_seen },
  { sort: 'firstSeenAt', order: 'desc', label: m.players_column_first_seen },
  { sort: 'name', order: 'asc', label: m.common_name },
] as const

interface Props {
  search: PlayersSearch
  servers: Server[]
  onChange: (patch: Partial<PlayersSearch>) => void
}

export const PlayerFilters = ({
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
  const sort =
    SORTS.find((item) => {
      return item.sort === search.sort
    }) ?? SORTS[0]

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-2">
        <SearchInput
          value={search.q}
          onChange={onSearch}
          label={m.players_search()}
          placeholder={m.players_search_placeholder()}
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
        <Menu
          label={m.players_sort_label()}
          title={m.players_sort_label()}
          items={SORTS.map((item) => {
            return {
              label: item.label(),
              onSelect: () => {
                onChange({ sort: item.sort, order: item.order })
              },
            }
          })}
          className="nav:hidden"
        >
          <IconArrowsSort aria-hidden="true" className="text-dim" />
          {sort.label()}
        </Menu>
      </div>
      <fieldset className="-mx-5 flex gap-1.5 overflow-x-auto px-5 pb-1 [scrollbar-width:none] nav:mx-0 nav:flex-wrap nav:overflow-visible nav:px-0">
        <legend className="sr-only">{m.players_filters_label()}</legend>
        <FilterChip
          active={search.online === true}
          className="shrink-0"
          onClick={() => {
            onChange({ online: search.online ? undefined : true })
          }}
        >
          {m.players_filter_online()}
        </FilterChip>
        <span aria-hidden="true" className="mx-1 w-px shrink-0 bg-line" />
        {PLAYER_FLAGS.map((flag) => {
          const active = search.flag.includes(flag)
          return (
            <FilterChip
              key={flag}
              active={active}
              className="shrink-0"
              onClick={() => {
                onChange({
                  flag: active
                    ? search.flag.filter((item) => {
                        return item !== flag
                      })
                    : [...search.flag, flag],
                })
              }}
            >
              <FlagIcon flag={flag} />
              {flagLabel(flag)}
            </FilterChip>
          )
        })}
      </fieldset>
    </div>
  )
}
