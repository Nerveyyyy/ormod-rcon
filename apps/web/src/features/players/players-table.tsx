import type { Server } from '@ormod/api/schemas/servers'
import { useInfiniteQuery, useQueries } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import type { ColumnDef } from '@tanstack/react-table'
import { createColumnHelper } from '@tanstack/react-table'
import type { JSX } from 'react'
import { useMemo, useState } from 'react'
import type { ListSort, listFeatures } from '@/components/data-table/data-table'
import { DataTable } from '@/components/data-table/data-table'
import { Menu } from '@/components/ui/menu'
import { StateDot } from '@/components/ui/state-dot'
import { DROP, KEBAB } from '@/components/ui/table'
import { When } from '@/components/ui/when'
import { useCan } from '@/features/auth/permissions'
import { onlinePlayersQueryOptions } from '@/features/servers/queries'
import { cn } from '@/lib/utils'
import { m } from '@/paraglide/messages.js'
import { FlagChips } from './flags'
import type { ProfileAction } from './player-actions'
import { PlayerDialogs, playerMenuItems } from './player-actions'
import type { Player } from './queries'
import { playersQueryOptions } from './queries'
import type { PlayersSearch } from './search'

type Row = Player & { id: string }

const columnHelper = createColumnHelper<typeof listFeatures, Row>()

// which server each online player is on, from the open sessions per server
const useOnlineServers = (servers: Server[]): Map<string, string> => {
  const online = servers.filter((server) => {
    return server.status.state === 'online'
  })
  return useQueries({
    queries: online.map((server) => {
      return onlinePlayersQueryOptions(server.id)
    }),
    combine: (results) => {
      const where = new Map<string, string>()
      results.forEach((result, index) => {
        for (const player of result.data ?? []) {
          where.set(player.steamId, online[index]?.name ?? '')
        }
      })
      return where
    },
  })
}

interface Props {
  search: PlayersSearch
  servers: Server[]
  onSortChange: (sort: ListSort<PlayersSearch['sort']>) => void
  className?: string
}

export const PlayersTable = ({
  search,
  servers,
  onSortChange,
  className,
}: Props): JSX.Element => {
  const navigate = useNavigate()
  const query = useInfiniteQuery(playersQueryOptions(search))
  const where = useOnlineServers(servers)
  const canOperate = useCan({ server: ['operate'] })
  const canBan = useCan({ ban: ['create'] })
  const [target, setTarget] = useState<{
    action: ProfileAction
    player: Row
  } | null>(null)

  const columns = useMemo(() => {
    return columnHelper.columns([
      columnHelper.accessor('name', {
        header: () => {
          return m.common_name()
        },
        size: 240,
        meta: { className: 'max-nav:w-[40%]!' },
        cell: ({ row }) => {
          return (
            <span className="flex min-w-0 items-center gap-2">
              {row.original.online && (
                <StateDot
                  tone="ok"
                  label={m.players_online()}
                  hideLabel
                  className="nav:hidden"
                />
              )}
              <Link
                to="/players/$steamId"
                params={{ steamId: row.original.steamId }}
                className="truncate font-medium hover:underline"
              >
                {row.original.name}
              </Link>
            </span>
          )
        },
      }),
      columnHelper.display({
        id: 'flags',
        header: () => {
          return m.players_column_flags()
        },
        size: 260,
        meta: { className: 'max-nav:w-auto!' },
        cell: ({ row }) => {
          return <FlagChips flags={row.original.flags} compact />
        },
      }),
      columnHelper.display({
        id: 'state',
        header: () => {
          return m.players_column_state()
        },
        size: 190,
        meta: { className: DROP },
        cell: ({ row }) => {
          if (!row.original.online) {
            return <span className="text-dim">{m.players_offline()}</span>
          }
          const server = where.get(row.original.steamId)
          return (
            <span className="flex min-w-0 items-baseline gap-2">
              <StateDot tone="ok" label={m.players_online()} />
              {server && servers.length > 1 && (
                <span className="min-w-0 truncate text-[13.5px] text-dim">
                  {server}
                </span>
              )}
            </span>
          )
        },
      }),
      columnHelper.accessor('lastSeenAt', {
        header: () => {
          return m.players_column_last_seen()
        },
        size: 120,
        meta: { className: DROP },
        cell: ({ row }) => {
          return <When iso={row.original.lastSeenAt} short />
        },
      }),
      columnHelper.accessor('firstSeenAt', {
        header: () => {
          return m.players_column_first_seen()
        },
        size: 120,
        meta: { className: DROP },
        cell: ({ row }) => {
          return <When iso={row.original.firstSeenAt} short />
        },
      }),
      columnHelper.display({
        id: 'actions',
        header: () => {
          return <span className="sr-only">{m.ui_actions()}</span>
        },
        size: 42,
        meta: { className: cn(KEBAB, 'max-nav:w-[42px]!') },
        cell: ({ row }) => {
          const player = row.original
          return (
            <Menu
              label={m.overview_player_actions({ name: player.name })}
              title={player.name}
              items={playerMenuItems(
                {
                  online: false,
                  watched: player.flags.includes('watched'),
                  canOperate,
                  canBan,
                  withProfile: true,
                },
                (action) => {
                  if (action === 'profile') {
                    void navigate({
                      to: '/players/$steamId',
                      params: { steamId: player.steamId },
                    })
                  } else setTarget({ action, player })
                }
              )}
            />
          )
        },
      }),
    ]) as ColumnDef<typeof listFeatures, Row>[]
  }, [where, servers.length, canOperate, canBan, navigate])

  const filtered =
    search.q !== '' ||
    search.flag.length > 0 ||
    search.online !== undefined ||
    search.serverId !== undefined

  return (
    <>
      <DataTable
        label={m.nav_players()}
        columns={columns}
        query={query}
        sort={{ sort: search.sort, order: search.order }}
        onSortChange={onSortChange}
        resetKey={JSON.stringify(search)}
        emptyMessage={filtered ? m.players_empty_filtered() : m.players_empty()}
        className={className}
      />
      <PlayerDialogs
        action={target?.action ?? null}
        player={target?.player ?? { steamId: '', name: '' }}
        watched={target?.player.flags.includes('watched') ?? false}
        onClose={() => {
          setTarget(null)
        }}
      />
    </>
  )
}
