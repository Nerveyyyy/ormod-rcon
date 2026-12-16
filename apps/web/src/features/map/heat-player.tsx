import { IconX } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import type { JSX, ReactNode } from 'react'
import { useState } from 'react'
import { SearchInput } from '@/components/data-table/search-input'
import { Button } from '@/components/ui/button'
import { playerQueryOptions } from '@/features/players/queries'
import { errorMessage } from '@/lib/errors'
import { m } from '@/paraglide/messages.js'
import { heatPlayersQueryOptions } from './queries'

interface Props {
  steamId: string | undefined
  onPick: (steamId: string | undefined) => void
  // the matches take the place of the ranking
  children: ReactNode
}

export const HeatPlayer = ({
  steamId,
  onPick,
  children,
}: Props): JSX.Element => {
  const [q, setQ] = useState('')
  const found = useQuery({
    ...heatPlayersQueryOptions(q),
    enabled: q !== '',
  })
  const { data: player } = useQuery({
    ...playerQueryOptions(steamId ?? ''),
    enabled: steamId !== undefined,
  })
  const items = found.data?.items ?? []

  return (
    <>
      <SearchInput
        value={q}
        onChange={setQ}
        label={m.map_heat_player_find()}
        placeholder={m.map_heat_player_find()}
        className="mx-5 mb-2.5 max-nav:mx-4 max-nav:mb-2"
      />
      {steamId && q === '' && (
        <div className="mx-5 mb-2.5 flex items-center justify-between gap-2 border-y border-line-2 py-1.5 max-nav:mx-4">
          <span className="min-w-0">
            <span className="block truncate font-semibold">
              {player?.name ?? steamId}
            </span>
            <Link
              to="/players/$steamId"
              params={{ steamId }}
              className="text-[13px] text-muted underline underline-offset-4"
            >
              {m.map_heat_player_profile()}
            </Link>
          </span>
          <Button
            variant="plain"
            size="icon"
            aria-label={m.map_heat_player_clear()}
            title={m.map_heat_player_clear()}
            onClick={() => {
              onPick(undefined)
            }}
          >
            <IconX aria-hidden="true" />
          </Button>
        </div>
      )}
      {q === '' ? (
        children
      ) : (
        <ul className="px-2.5 pb-3 max-nav:px-1.5">
          {items.map((match) => {
            return (
              <li key={match.steamId}>
                <button
                  type="button"
                  onClick={() => {
                    setQ('')
                    onPick(match.steamId)
                  }}
                  className="block w-full truncate rounded-[7px] px-2.5 py-[7px] text-left font-medium transition-colors duration-150 hover:bg-fg/4 focus-visible:-outline-offset-2"
                >
                  {match.name}
                </button>
              </li>
            )
          })}
          {found.isError && (
            <li role="alert" className="px-2.5 py-2 text-sm text-muted">
              {errorMessage(found.error)}
            </li>
          )}
          {found.isSuccess && items.length === 0 && (
            <li className="px-2.5 py-2 text-sm text-muted">
              {m.map_heat_player_none()}
            </li>
          )}
        </ul>
      )}
    </>
  )
}
