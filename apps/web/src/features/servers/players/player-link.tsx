import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import type { JSX } from 'react'
import { shortSteamId } from '@/components/ui/steam-id'
import { playerNamesQueryOptions } from './queries'

interface Props {
  serverId: string
  steamId: string
  // a name the row already carries
  name?: string
}

// a player's name, or the short Steam ID when the panel has no name for them
export const PlayerLink = ({ serverId, steamId, name }: Props): JSX.Element => {
  const { data: names } = useQuery({
    ...playerNamesQueryOptions(serverId),
    enabled: name === undefined,
  })
  const known = name ?? names?.get(steamId)
  return (
    <Link
      to="/players/$steamId"
      params={{ steamId }}
      className={
        known
          ? 'font-medium hover:underline'
          : 'font-mono text-[13px] text-muted hover:text-fg hover:underline'
      }
    >
      {known ?? shortSteamId(steamId)}
    </Link>
  )
}
