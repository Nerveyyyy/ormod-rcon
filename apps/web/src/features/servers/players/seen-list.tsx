import { useInfiniteQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import type { JSX } from 'react'
import type { PagedColumn } from '@/components/data-table/paged-table'
import { PagedTable } from '@/components/data-table/paged-table'
import { StateDot } from '@/components/ui/state-dot'
import { SteamId } from '@/components/ui/steam-id'
import { DROP } from '@/components/ui/table'
import { When } from '@/components/ui/when'
import { FlagChips } from '@/features/players/flags'
import type { Player } from '@/features/players/queries'
import { m } from '@/paraglide/messages.js'
import { seenPlayersQueryOptions } from './queries'

type Row = Player & { id: string }

const COLUMNS: PagedColumn<Row>[] = [
  {
    id: 'name',
    header: m.common_name(),
    cell: (player) => {
      return (
        <Link
          to="/players/$steamId"
          params={{ steamId: player.steamId }}
          className="font-medium hover:underline"
        >
          {player.name}
        </Link>
      )
    },
  },
  {
    id: 'steamId',
    header: m.overview_column_steamid(),
    className: `${DROP} w-36`,
    cell: (player) => {
      return <SteamId steamId={player.steamId} />
    },
  },
  {
    id: 'flags',
    header: m.players_column_flags(),
    className: DROP,
    cell: (player) => {
      return <FlagChips flags={player.flags} />
    },
  },
  {
    id: 'lastSeenAt',
    header: m.players_column_last_seen(),
    className: 'w-44 text-right',
    cell: (player) => {
      return player.online ? (
        <StateDot tone="ok" label={m.players_online()} />
      ) : (
        <When iso={player.lastSeenAt} short className="text-muted" />
      )
    },
  },
]

interface Props {
  serverId: string
  q: string
}

export const SeenList = ({ serverId, q }: Props): JSX.Element => {
  const query = useInfiniteQuery(seenPlayersQueryOptions(serverId, q))
  return (
    <PagedTable
      label={m.players_seen_label()}
      columns={COLUMNS}
      query={query}
      emptyMessage={q ? m.players_search_empty() : m.players_seen_empty()}
    />
  )
}
