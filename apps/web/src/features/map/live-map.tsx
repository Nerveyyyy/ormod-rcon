import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import type { JSX, ReactNode } from 'react'
import { useMemo, useRef, useState } from 'react'
import { useCan } from '@/features/auth/permissions'
import { communityQueryOptions } from '@/features/community/queries'
import { liveQueryOptions } from '@/features/servers/queries'
import { errorMessage } from '@/lib/errors'
import { timeAgo } from '@/lib/time'
import { m } from '@/paraglide/messages.js'
import type { MapHandle } from './map-view'
import { MapView } from './map-view'
import { tracksOf } from './movement'
import type { PlacedPlayer } from './player-panel'
import { PlayerPanel } from './player-panel'
import {
  mapsQueryOptions,
  movementQueryOptions,
  worldQueryOptions,
} from './queries'
import { GRID_WORLD, placeAt } from './world'

const STALE_MS = 60_000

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
}

export const LiveMap = ({ serverId }: Props): JSX.Element => {
  const map = useRef<MapHandle>(null)
  const [steamId, setSteamId] = useState<string | null>(null)
  const movement = useQuery(movementQueryOptions(serverId))
  const maps = useQuery(mapsQueryOptions)
  const { data } = movement
  const stored = maps.data?.find((file) => {
    return file.seed === data?.seed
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

  const fileError = data && (maps.error ?? file.error)
  const noFile = data !== undefined && maps.isSuccess && !stored
  const world = file.data ?? (noFile || fileError ? GRID_WORLD : undefined)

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

  return (
    <div className="grid min-h-0 flex-1 grid-cols-[minmax(0,1fr)_316px] grid-rows-[minmax(0,1fr)] border-t border-line max-[1180px]:grid-cols-[minmax(0,1fr)_280px] max-nav:grid-cols-[minmax(0,1fr)] max-nav:grid-rows-[minmax(0,1fr)_34%]">
      <MapView
        ref={map}
        world={world}
        movement={data}
        tracks={tracks}
        online={onlineIndexes}
        selected={known ? index : null}
        onSelect={select}
        error={
          movement.error && !data ? errorMessage(movement.error) : undefined
        }
        notice={notice}
      />
      <PlayerPanel
        serverId={serverId}
        online={online}
        selected={selected}
        onSelect={(player) => {
          select(player)
          const last = player === null ? undefined : tracks[player]?.at(-1)
          if (last) map.current?.flyTo(last.x, last.z)
        }}
        empty={empty}
        status={status}
      />
    </div>
  )
}
