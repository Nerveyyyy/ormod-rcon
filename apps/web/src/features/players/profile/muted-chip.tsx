import { IconMessageOff } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import type { JSX } from 'react'
import { Chip } from '@/components/ui/chip'
import { useAllServers } from '@/features/servers/order'
import { m } from '@/paraglide/messages.js'
import { mutesQueryOptions } from '../queries'

interface Props {
  steamId: string
}

export const MutedChip = ({ steamId }: Props): JSX.Element | null => {
  const { data } = useQuery(mutesQueryOptions(steamId))
  const servers = useAllServers()
  if (!data || data.items.length === 0) return null
  const names = data.items.map((mute) => {
    return (
      servers.find((server) => {
        return server.id === mute.serverId
      })?.name ?? mute.serverId
    )
  })
  return (
    <Chip
      tone="watch"
      title={m.players_muted_chip_title({ servers: names.join(', ') })}
    >
      <IconMessageOff aria-hidden="true" />
      {m.players_muted_chip()}
    </Chip>
  )
}
