import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import type { JSX, ReactNode } from 'react'
import { useMemo, useRef, useState } from 'react'
import { useCan } from '@/features/auth/permissions'
import { communityQueryOptions } from '@/features/community/queries'
import { teamsQueryOptions } from '@/features/players/queries'
import { matesAt } from '@/features/players/team-history'
import { liveQueryOptions } from '@/features/servers/queries'
import { errorMessage } from '@/lib/errors'
import { timeAgo } from '@/lib/time'
import { m } from '@/paraglide/messages.js'
import { BaseCard } from './base-card'
import { heatAt, heatText, reasonLines } from './heat'
import { HeatBar, HeatLegend } from './heat-bar'
import { HeatPanel } from './heat-panel'
import type { MapHandle } from './map-view'
import { MapView } from './map-view'
import type { Death } from './movement'
import { playersAt, pollOf, positionAt, tracksOf } from './movement'
import type { PlacedPlayer, Teammate } from './player-panel'
import { PlayerPanel } from './player-panel'
import type { HeatFilters } from './queries'
import {
  heatQueryOptions,
  mapsQueryOptions,
  movementQueryOptions,
  serverBasesQueryOptions,
  windowQueryOptions,
  worldQueryOptions,
} from './queries'
import type { Encounter } from './timeline'
import { encountersOf, nearbyAt } from './timeline'
import { TimelineBar } from './timeline-bar'
import { Encounters, Nearby } from './timeline-card'
import type { TimelineSearch } from './use-timeline'
import { useTimeline } from './use-timeline'
import type { World } from './world'
import { GRID_WORLD, placeAt } from './world'

const STALE_MS = 60_000
const TEAM_POLL_MS = 30_000
// the same one each time, so the marks of the bar are not drawn again
const NO_DEATHS: Death[] = []

const SettingsLink = ({ children }: { children: string }): JSX.Element => {
  return (
    <Link
      to="/settings"
      className="font-medium text-fg underline underline-offset-4"
    >
      {children}
    </Link>
  )
}

interface Props {
  serverId: string
  // the heat map instead of the players
  filters: HeatFilters | undefined
  onFiltersChange: (next: Partial<HeatFilters>) => void
  // a window of the past instead of now
  past: TimelineSearch | undefined
  onPastChange: (next: TimelineSearch) => void
  // the chosen player, kept from one view to the next
  steamId: string | undefined
  // how many servers the caller may read
  servers: number
  // the bases layer is on when the map opens
  basesFirst: boolean
}

// One map for all views, so going from one to another keeps the 3D scene
export const PlayerMap = ({
  serverId,
  filters,
  onFiltersChange,
  past,
  onPastChange,
  steamId,
  servers,
  basesFirst,
}: Props): JSX.Element => {
  const map = useRef<MapHandle>(null)
  const timeline = useTimeline(past, onPastChange)
  const live = useQuery({
    ...movementQueryOptions(serverId),
    enabled: !filters && !timeline,
  })
  const then = useQuery(
    windowQueryOptions(
      serverId,
      timeline && { from: timeline.from, to: timeline.to }
    )
  )
  const movement = timeline ? then : live
  const heatQuery = useQuery(heatQueryOptions(filters))
  const maps = useQuery(mapsQueryOptions)
  const [basesOn, setBasesOn] = useState(basesFirst)
  const [baseId, setBaseId] = useState<string | null>(null)
  const { data: bases } = useQuery(serverBasesQueryOptions(serverId, basesOn))
  const base = basesOn
    ? bases?.find(({ id }) => {
        return id === baseId
      })
    : undefined
  const data = filters ? undefined : movement.data
  // the world drawn last, and whose it is
  const [last, setLast] = useState<{ seed: string | null; world: World }>()
  const older = heatQuery.isPlaceholderData
  // an older answer stays until the next one, unless it is of another world
  const heat =
    older && heatQuery.data?.seed !== last?.seed ? undefined : heatQuery.data
  const stale = older && heat !== undefined
  const answer = filters ? heat : data
  const stored = maps.data?.find((file) => {
    return file.seed === answer?.seed
  })
  const file = useQuery(worldQueryOptions(stored))
  const { data: community } = useQuery(communityQueryOptions)
  const { data: count } = useQuery({
    ...liveQueryOptions,
    select: (live) => {
      return live[serverId]?.info?.players
    },
  })
  const canUpdate = useCan({ community: ['update'] })

  const fileError = answer && (maps.error ?? file.error)
  const noFile = answer !== undefined && maps.isSuccess && !stored
  const opened = file.data ?? (noFile || fileError ? GRID_WORLD : undefined)
  if (
    answer &&
    opened &&
    !(last?.world === opened && last.seed === answer.seed)
  ) {
    setLast({ seed: answer.seed, world: opened })
  }
  // the map stays while the next answer loads, so it does not blink
  const keep = answer
    ? answer.seed === last?.seed
    : filters || movement.isPending
  const world = opened ?? (keep ? last?.world : undefined)

  const newest = data?.frames.at(-1)
  // an empty server adds no frames, so the last one still shows who left
  const nobody = !timeline && count === 0
  const tracks = useMemo(() => {
    return data ? tracksOf(data) : []
  }, [data])
  const poll = useMemo(() => {
    return pollOf(data?.frames ?? [])
  }, [data])
  // the playhead, or the newest frame
  const moment = timeline?.moment ?? newest?.at
  const online = useMemo((): PlacedPlayer[] => {
    if (!data || moment === undefined || nobody) return []
    return playersAt(data.frames, poll, moment)
      .map((index) => {
        const at = positionAt(tracks[index]!, moment)!
        return {
          ...data.players[index]!,
          index,
          // a blank keeps the row as tall as it will be
          place: world ? placeAt(world, at.x, at.z) : '\u00a0',
        }
      })
      .sort((a, b) => {
        return a.name.localeCompare(b.name)
      })
  }, [data, tracks, poll, moment, nobody, world])
  const onlineIndexes = useMemo(() => {
    return online.map((player) => {
      return player.index
    })
  }, [online])

  const index =
    data?.players.findIndex((player) => {
      return player.steamId === steamId
    }) ?? -1
  const known = data?.players[index]
  const selected =
    online.find((player) => {
      return player.index === index
    }) ??
    (known && { ...known, index })

  const teams = useInfiniteQuery({
    ...teamsQueryOptions(serverId, steamId ?? ''),
    enabled: steamId !== undefined && !filters,
    refetchInterval: timeline ? false : TEAM_POLL_MS,
  })
  const teamsAt = timeline?.moment ?? Number.POSITIVE_INFINITY
  const mates = useMemo((): Teammate[] | undefined => {
    if (!teams.data || !steamId) return
    // shortcut: the newest 50 teams, read further pages once a window of the
    // past can be older than that
    const items = teams.data.pages.flatMap((page) => {
      return page.items
    })
    return matesAt(items, steamId, teamsAt).map((mate) => {
      const here = online.find((player) => {
        return player.steamId === mate.steamId
      })
      const seen = data?.players.findIndex((player) => {
        return player.steamId === mate.steamId
      })
      return here ?? { ...mate, index: seen === -1 ? undefined : seen }
    })
  }, [teams.data, steamId, teamsAt, online, data])
  const mateIndexes = useMemo(() => {
    return (mates ?? []).flatMap(({ index: mate, place }) => {
      return mate === undefined || place === undefined ? [] : [mate]
    })
  }, [mates])

  const replayed = timeline && data
  const encounters = useMemo(() => {
    return replayed && index !== -1
      ? encountersOf(replayed, tracks, poll, index)
      : []
  }, [replayed, tracks, poll, index])

  const select = (player: number | null): void => {
    if (player !== null) setBaseId(null)
    onFiltersChange({
      steamId: player === null ? undefined : data?.players[player]?.steamId,
    })
  }
  const showPlayer = (player: number | null): void => {
    select(player)
    const at =
      player === null || moment === undefined
        ? null
        : positionAt(tracks[player]!, moment)
    if (at) map.current?.flyTo(at.x, at.z, 1_100)
  }
  // the playhead stops there, with both of them in view
  const showEncounter = ({ death, killer }: Encounter): void => {
    timeline?.show(death.at)
    const { x, z } = killer ?? death
    const apart = Math.hypot(x - death.x, z - death.z)
    map.current?.flyTo(
      (x + death.x) / 2,
      (z + death.z) / 2,
      Math.max(600, 5 * apart)
    )
  }

  let status: ReactNode
  if (steamId && data && !known) {
    status = (
      <>
        {m.map_timeline_unseen()}{' '}
        <button
          type="button"
          onClick={() => {
            select(null)
          }}
          className="font-medium text-fg underline underline-offset-4"
        >
          {m.map_card_clear()}
        </button>
      </>
    )
  } else if (!timeline && community?.positionIntervalSeconds === 0) {
    status = (
      <>
        {m.map_positions_off()}{' '}
        {canUpdate && <SettingsLink>{m.map_positions_off_link()}</SettingsLink>}
      </>
    )
  } else if (!timeline && newest && !nobody) {
    const asked = Math.max(movement.dataUpdatedAt, movement.errorUpdatedAt)
    if (asked - newest.at > STALE_MS) {
      status = m.map_positions_age({
        ago: timeAgo(new Date(newest.at).toISOString()),
      })
    }
  }

  let notice: ReactNode
  if (fileError) notice = errorMessage(fileError)
  else if (noFile) {
    notice = (
      <>
        {m.map_no_file()}{' '}
        {canUpdate && <SettingsLink>{m.map_no_file_link()}</SettingsLink>}
      </>
    )
  }

  let empty: string = m.map_positions_none()
  if (movement.isPending) empty = m.common_loading()
  else if (nobody) empty = m.overview_players_empty()
  else if (timeline && movement.error) empty = errorMessage(movement.error)
  else if (timeline) {
    empty = newest ? m.map_timeline_nobody() : m.map_timeline_none()
  }

  const error = filters ? heatQuery.error : movement.error

  return (
    <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_316px] grid-rows-[minmax(0,1fr)] border-t border-line max-[1180px]:grid-cols-[minmax(0,1fr)_280px] max-nav:grid-cols-[minmax(0,1fr)] max-nav:grid-rows-[minmax(0,1fr)_34%]">
      <div className="flex min-h-0 min-w-0 flex-col">
        <MapView
          ref={map}
          world={world}
          movement={data}
          tracks={tracks}
          online={onlineIndexes}
          selected={known ? index : null}
          mates={known ? mateIndexes : []}
          onSelect={select}
          bases={basesOn ? bases : undefined}
          basesOn={basesOn}
          onBasesOn={setBasesOn}
          steamId={known ? steamId : undefined}
          base={base?.id ?? null}
          onBase={(id) => {
            setBaseId(id)
          }}
          layer={
            filters && {
              heat,
              stale,
              tipAt: (x, z) => {
                const value = heat && heatAt(heat, x, z)
                if (!value || !world) return
                return [
                  heatText(heat.kind, value),
                  placeAt(world, x, z),
                  ...(heat.kind === 'deaths'
                    ? reasonLines(heat, x, z, filters.by)
                    : []),
                ]
              },
            }
          }
          replay={
            timeline && {
              from: timeline.from,
              timeAt: timeline.timeAt,
              playersAt: (at) => {
                return playersAt(data?.frames ?? [], poll, at)
              },
              encounters,
            }
          }
          error={error && !answer ? errorMessage(error) : undefined}
          notice={notice}
          bar={
            filters && <HeatBar filters={filters} onChange={onFiltersChange} />
          }
        >
          {filters && <HeatLegend kind={heat?.kind ?? filters.kind} />}
        </MapView>
        {timeline && (
          <TimelineBar
            timeline={timeline}
            deaths={data?.deaths ?? NO_DEATHS}
            selected={known ? index : null}
          />
        )}
      </div>
      {filters ? (
        <HeatPanel
          filters={filters}
          onFilters={onFiltersChange}
          heat={heat}
          stale={stale}
          error={heatQuery.error}
          onRetry={() => {
            void heatQuery.refetch()
          }}
          world={world}
          servers={filters.serverId === undefined ? servers : 1}
          status={filters.kind === 'deaths' ? undefined : status}
          onPlace={(x, z) => {
            map.current?.flyTo(x, z, 900)
          }}
        />
      ) : (
        <PlayerPanel
          serverId={serverId}
          title={timeline ? m.map_timeline_online() : m.map_online()}
          online={online}
          selected={selected}
          mates={mates}
          onSelect={showPlayer}
          empty={empty}
          status={status}
          base={
            base && (
              <BaseCard
                base={base}
                onClose={() => {
                  setBaseId(null)
                }}
              />
            )
          }
          past={
            timeline &&
            data && {
              encounters: (
                <Encounters
                  encounters={encounters}
                  players={data.players}
                  poll={poll}
                  onShow={showEncounter}
                />
              ),
              nearby: selected?.place !== undefined && (
                <Nearby
                  nearby={nearbyAt(
                    onlineIndexes,
                    tracks,
                    index,
                    timeline.moment
                  )}
                  mates={mateIndexes}
                  players={data.players}
                  onSelect={showPlayer}
                />
              ),
            }
          }
        />
      )}
    </div>
  )
}
