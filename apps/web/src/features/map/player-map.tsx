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
import { heatAt, heatText, reasonLines } from './heat'
import { HeatBar, HeatLegend } from './heat-bar'
import { HeatPanel } from './heat-panel'
import type { MapHandle } from './map-view'
import { MapView } from './map-view'
import { tracksOf } from './movement'
import type { PlacedPlayer, Teammate } from './player-panel'
import { PlayerPanel } from './player-panel'
import type { HeatFilters } from './queries'
import {
  heatQueryOptions,
  mapsQueryOptions,
  movementQueryOptions,
  worldQueryOptions,
} from './queries'
import type { World } from './world'
import { GRID_WORLD, placeAt } from './world'

const STALE_MS = 60_000
const TEAM_POLL_MS = 30_000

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
  // how many servers the caller may read
  servers: number
}

// One map for both views, so going from one to the other keeps the 3D scene
export const PlayerMap = ({
  serverId,
  filters,
  onFiltersChange,
  servers,
}: Props): JSX.Element => {
  const map = useRef<MapHandle>(null)
  const [steamId, setSteamId] = useState<string | null>(null)
  const movement = useQuery({
    ...movementQueryOptions(serverId),
    enabled: !filters,
  })
  const heatQuery = useQuery(heatQueryOptions(filters))
  const maps = useQuery(mapsQueryOptions)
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
  const nobody = count === 0
  const tracks = useMemo(() => {
    return data ? tracksOf(data) : []
  }, [data])
  const online = useMemo((): PlacedPlayer[] => {
    if (!data || !newest || nobody) return []
    return newest.players
      .map((index, i) => {
        return {
          ...data.players[index]!,
          index,
          // a blank keeps the row as tall as it will be
          place: world ? placeAt(world, newest.x[i]!, newest.z[i]!) : '\u00a0',
        }
      })
      .sort((a, b) => {
        return a.name.localeCompare(b.name)
      })
  }, [data, newest, nobody, world])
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
    enabled: steamId !== null && !filters,
    refetchInterval: TEAM_POLL_MS,
  })
  const mates = useMemo((): Teammate[] | undefined => {
    if (!teams.data || steamId === null) return
    const items = teams.data.pages.flatMap((page) => {
      return page.items
    })
    return matesAt(items, steamId, Number.POSITIVE_INFINITY).map((mate) => {
      const here = online.find((player) => {
        return player.steamId === mate.steamId
      })
      const seen = data?.players.findIndex((player) => {
        return player.steamId === mate.steamId
      })
      return here ?? { ...mate, index: seen === -1 ? undefined : seen }
    })
  }, [teams.data, steamId, online, data])
  const mateIndexes = useMemo(() => {
    return (mates ?? []).flatMap(({ index: mate, place }) => {
      return mate === undefined || place === undefined ? [] : [mate]
    })
  }, [mates])

  const select = (player: number | null): void => {
    setSteamId((player !== null && data?.players[player]?.steamId) || null)
  }

  let status: ReactNode
  if (community?.positionIntervalSeconds === 0) {
    status = (
      <>
        {m.map_positions_off()}{' '}
        {canUpdate && <SettingsLink>{m.map_positions_off_link()}</SettingsLink>}
      </>
    )
  } else if (newest && !nobody) {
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

  let empty = m.map_positions_none()
  if (movement.isPending) empty = m.common_loading()
  else if (nobody) empty = m.overview_players_empty()

  const error = filters ? heatQuery.error : movement.error

  return (
    <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_316px] grid-rows-[minmax(0,1fr)] border-t border-line max-[1180px]:grid-cols-[minmax(0,1fr)_280px] max-nav:grid-cols-[minmax(0,1fr)] max-nav:grid-rows-[minmax(0,1fr)_34%]">
      <MapView
        ref={map}
        world={world}
        movement={data}
        tracks={tracks}
        online={onlineIndexes}
        selected={known ? index : null}
        mates={known ? mateIndexes : []}
        onSelect={select}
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
        error={error && !answer ? errorMessage(error) : undefined}
        notice={notice}
        bar={
          filters && <HeatBar filters={filters} onChange={onFiltersChange} />
        }
      >
        {filters && <HeatLegend kind={heat?.kind ?? filters.kind} />}
      </MapView>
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
          online={online}
          selected={selected}
          mates={mates}
          onSelect={(player) => {
            select(player)
            const at = player === null ? undefined : tracks[player]?.at(-1)
            if (at) map.current?.flyTo(at.x, at.z, 1_100)
          }}
          empty={empty}
          status={status}
        />
      )}
    </div>
  )
}
