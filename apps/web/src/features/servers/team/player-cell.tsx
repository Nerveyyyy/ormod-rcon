import { useQuery } from '@tanstack/react-query'
import type { JSX } from 'react'
import { SteamId } from '@/components/ui/steam-id'
import { PlayerLink } from '../players/player-link'
import { playerNamesQueryOptions } from '../players/queries'

interface Props {
  serverId: string
  steamId: string
}

// a known player's name with the Steam ID beside it, else the short Steam ID
export const PlayerCell = ({ serverId, steamId }: Props): JSX.Element => {
  const { data: names } = useQuery(playerNamesQueryOptions(serverId))
  return (
    <span className="flex items-center gap-3">
      <PlayerLink serverId={serverId} steamId={steamId} />
      {names?.has(steamId) && (
        <SteamId steamId={steamId} className="max-nav:hidden" />
      )}
    </span>
  )
}
