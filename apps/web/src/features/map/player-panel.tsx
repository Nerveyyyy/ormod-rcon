import { IconX } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import type { JSX, ReactNode } from 'react'
import { useEffect, useRef, useState } from 'react'
import { SearchInput } from '@/components/data-table/search-input'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import { SectionHeading } from '@/components/ui/section-heading'
import { onlinePlayersQueryOptions } from '@/features/servers/queries'
import { dateTime } from '@/lib/time'
import { cn } from '@/lib/utils'
import { m } from '@/paraglide/messages.js'

export interface PlacedPlayer {
  index: number
  steamId: string
  name: string
  // where they are, nothing once they left
  place?: string
}

// one who left a while ago has no number on the map
export type Teammate = Omit<PlacedPlayer, 'index'> & { index?: number }

interface TeamProps {
  mates: Teammate[]
  onSelect: (player: number) => void
}

const TeamList = ({ mates, onSelect }: TeamProps): JSX.Element => {
  return (
    <section aria-labelledby="map-team" className="mb-3">
      <h4 id="map-team" className="text-[14.5px] text-muted">
        {m.map_card_team()}
      </h4>
      <ul className="-mx-2">
        {mates.map(({ index, steamId, name, place }) => {
          return (
            <li key={steamId}>
              <button
                type="button"
                disabled={index === undefined}
                onClick={() => {
                  if (index !== undefined) onSelect(index)
                }}
                className="flex w-full items-center gap-2 rounded-[7px] px-2 py-1 text-left text-[14.5px] transition-colors duration-150 enabled:hover:bg-fg/4"
              >
                <span
                  aria-hidden="true"
                  className={cn(
                    'size-2 shrink-0 rounded-full',
                    place === undefined ? 'bg-offline' : 'bg-(--map-mate)'
                  )}
                />
                <span className="max-w-[60%] shrink-0 truncate font-medium">
                  {name}
                </span>
                <span className="ml-auto truncate text-[13px] text-dim">
                  {place ?? m.map_card_offline()}
                </span>
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}

interface CardProps {
  serverId: string
  player: PlacedPlayer
  // nothing until the answer is there
  mates: Teammate[] | undefined
  onSelect: (player: number | null) => void
}

const PlayerCard = ({
  serverId,
  player,
  mates,
  onSelect,
}: CardProps): JSX.Element => {
  const card = useRef<HTMLElement>(null)
  const { data: sessions } = useQuery(onlinePlayersQueryOptions(serverId))
  const joinedAt = sessions?.find((session) => {
    return session.steamId === player.steamId
  })?.joinedAt

  // on a phone the list scrolls the card away
  // biome-ignore lint/correctness/useExhaustiveDependencies: once per player
  useEffect(() => {
    card.current?.scrollIntoView({ block: 'nearest' })
  }, [player.steamId])

  return (
    <section
      ref={card}
      aria-label={player.name}
      className="mx-5 mt-0.5 mb-3 border-y border-line-2 pt-3 pb-3.5 max-nav:mx-4"
    >
      <div className="flex items-center justify-between gap-2">
        <h3 className="text-base font-semibold [overflow-wrap:anywhere]">
          {player.name}
        </h3>
        <Button
          variant="plain"
          size="icon"
          aria-label={m.map_card_clear()}
          onClick={() => {
            onSelect(null)
          }}
        >
          <IconX aria-hidden="true" />
        </Button>
      </div>
      <dl className="mt-2 mb-3 grid grid-cols-[auto_1fr] gap-x-3 gap-y-[5px] text-[14.5px] [&_dd]:text-right [&_dd]:font-medium [&_dt]:text-muted">
        <dt>{m.map_card_where()}</dt>
        <dd>{player.place ?? m.map_card_offline()}</dd>
        {player.place !== undefined && joinedAt && (
          <>
            <dt>{m.map_card_since()}</dt>
            <dd>{dateTime(joinedAt)}</dd>
          </>
        )}
        {mates?.length === 0 && (
          <>
            <dt>{m.map_card_team()}</dt>
            <dd>{m.map_card_team_none()}</dd>
          </>
        )}
      </dl>
      {mates && mates.length > 0 && (
        <TeamList mates={mates} onSelect={onSelect} />
      )}
      <Button asChild size="sm" className="w-full">
        <Link to="/players/$steamId" params={{ steamId: player.steamId }}>
          {m.map_card_profile()}
        </Link>
      </Button>
    </section>
  )
}

interface Props {
  serverId: string
  online: PlacedPlayer[]
  selected: PlacedPlayer | undefined
  // the team of the selected one
  mates: Teammate[] | undefined
  onSelect: (player: number | null) => void
  // what stands in for the list when nobody is on it
  empty: string
  // how far the positions can be trusted
  status: ReactNode
}

export const PlayerPanel = ({
  serverId,
  online,
  selected,
  mates,
  onSelect,
  empty,
  status,
}: Props): JSX.Element => {
  const [find, setFind] = useState('')
  const needle = find.trim().toLowerCase()
  const shown = online.filter((player) => {
    return player.name.toLowerCase().includes(needle)
  })
  return (
    <aside
      aria-labelledby="map-online"
      className="flex min-h-0 flex-col overflow-y-auto border-line max-nav:border-t nav:border-l"
    >
      <SectionHeading
        id="map-online"
        title={m.map_online()}
        count={online.length}
        className="px-5 pt-3 pb-1.5 max-nav:px-4 max-nav:pt-1.5 max-nav:pb-0.5"
      />
      {status && (
        <p className="px-5 pb-3 text-sm text-muted max-nav:px-4">{status}</p>
      )}
      <SearchInput
        value={find}
        onChange={setFind}
        label={m.map_search()}
        placeholder={m.map_search()}
        className="mx-5 mb-2.5 max-nav:mx-4 max-nav:mb-2"
      />
      {selected && (
        <PlayerCard
          serverId={serverId}
          player={selected}
          mates={mates}
          onSelect={onSelect}
        />
      )}
      {shown.length === 0 ? (
        <EmptyState className="px-5 max-nav:px-4">
          {online.length === 0 ? empty : m.map_search_none()}
        </EmptyState>
      ) : (
        <ul className="px-2.5 pb-3 max-nav:px-1.5 nav:min-h-40 nav:flex-1 nav:overflow-y-auto">
          {shown.map((player) => {
            const pressed = player.index === selected?.index
            return (
              <li key={player.steamId}>
                <button
                  type="button"
                  aria-pressed={pressed}
                  onClick={() => {
                    onSelect(pressed ? null : player.index)
                  }}
                  className="block w-full rounded-[7px] px-2.5 py-[7px] text-left transition-colors duration-150 hover:bg-fg/4 focus-visible:-outline-offset-2 aria-pressed:bg-accent/10"
                >
                  <span className="block truncate font-medium">
                    {player.name}
                  </span>
                  <span className="block truncate text-[13px] text-dim">
                    {player.place}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
    </aside>
  )
}
