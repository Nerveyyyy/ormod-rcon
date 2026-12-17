import type { JSX } from 'react'
import { EmptyState } from '@/components/ui/empty-state'
import { clock } from '@/lib/time'
import { m } from '@/paraglide/messages.js'
import type { Movement } from './movement'
import { CardList, CardPerson } from './player-panel'
import type { Encounter } from './timeline'
import { NEAR_M } from './timeline'
import { EncounterIcon } from './timeline-bar'

const metresText = (metres: number): string => {
  return m.map_timeline_metres({ metres: Math.round(metres) })
}

const happened = (
  { death, kill }: Encounter,
  players: Movement['players']
): string => {
  if (kill) return m.map_timeline_killed({ name: players[death.player]!.name })
  const killer =
    death.killer === null ? death.killerName : players[death.killer]!.name
  return killer
    ? m.players_death_killed_by({ killer })
    : m.players_death_died({ cause: death.cause })
}

const details = ({ death, killer }: Encounter): string => {
  const { weapon, distance, headshot } = death
  return [
    weapon,
    distance !== null && metresText(distance),
    headshot && m.players_death_headshot(),
    death.killer !== null &&
      death.killer !== death.player &&
      !killer &&
      m.map_timeline_spot_unknown(),
  ]
    .filter(Boolean)
    .join(' · ')
}

interface EncountersProps {
  encounters: Encounter[]
  players: Movement['players']
  // the time between two saved positions
  poll: number
  onShow: (encounter: Encounter) => void
}

export const Encounters = ({
  encounters,
  players,
  poll,
  onShow,
}: EncountersProps): JSX.Element => {
  return (
    <CardList title={m.players_activity_deaths()}>
      {encounters.length === 0 ? (
        <EmptyState className="py-1">{m.map_timeline_quiet()}</EmptyState>
      ) : (
        <ul className="-mx-2 max-h-[224px] overflow-y-auto">
          {encounters.map((encounter) => {
            const { death, kill } = encounter
            return (
              <li key={death.id}>
                <button
                  type="button"
                  onClick={() => {
                    onShow(encounter)
                  }}
                  className="grid w-full grid-cols-[14px_minmax(0,1fr)_auto] items-center gap-x-2 rounded-[7px] px-2 py-1 text-left text-[14.5px] transition-colors duration-150 hover:bg-fg/4"
                >
                  <EncounterIcon kill={kill} />
                  <span className="truncate font-medium">
                    {happened(encounter, players)}
                  </span>
                  <span className="text-[13px] text-muted">
                    {clock(death.at)}
                  </span>
                  <span className="col-span-2 col-start-2 truncate text-[13px] text-dim">
                    {details(encounter)}
                  </span>
                </button>
              </li>
            )
          })}
        </ul>
      )}
      {encounters.some(({ killer }) => {
        return killer !== null
      }) && (
        <p className="mt-1 text-[13px] text-dim">
          {m.map_timeline_estimate({ seconds: Math.round(poll / 1_000) })}
        </p>
      )}
    </CardList>
  )
}

interface NearbyProps {
  nearby: { player: number; metres: number }[]
  mates: number[]
  players: Movement['players']
  onSelect: (player: number) => void
}

export const Nearby = ({
  nearby,
  mates,
  players,
  onSelect,
}: NearbyProps): JSX.Element => {
  return (
    <CardList title={m.map_timeline_nearby()}>
      {nearby.length === 0 ? (
        <EmptyState className="py-1">
          {m.map_timeline_nearby_none({ metres: NEAR_M })}
        </EmptyState>
      ) : (
        <ul className="-mx-2 max-h-[224px] overflow-y-auto">
          {nearby.map(({ player, metres }) => {
            const { steamId, name } = players[player]!
            const mate = mates.includes(player)
            return (
              <CardPerson
                key={steamId}
                name={name}
                dot={mate ? 'mate' : 'player'}
                detail={
                  mate
                    ? m.map_timeline_teammate({ metres: Math.round(metres) })
                    : metresText(metres)
                }
                onSelect={() => {
                  onSelect(player)
                }}
              />
            )
          })}
        </ul>
      )}
    </CardList>
  )
}
