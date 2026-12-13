import type { Server } from '@ormod/api/schemas/servers'
import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import type { ColumnDef } from '@tanstack/react-table'
import { createColumnHelper } from '@tanstack/react-table'
import type { JSX } from 'react'
import { useMemo, useState } from 'react'
import type { ListSort, listFeatures } from '@/components/data-table/data-table'
import { DataTable } from '@/components/data-table/data-table'
import type { MenuItem } from '@/components/ui/menu'
import { Menu } from '@/components/ui/menu'
import { SteamId } from '@/components/ui/steam-id'
import { DROP, KEBAB } from '@/components/ui/table'
import { When } from '@/components/ui/when'
import { useCan } from '@/features/auth/permissions'
import { playerQueryOptions } from '@/features/players/queries'
import { cn } from '@/lib/utils'
import { m } from '@/paraglide/messages.js'
import { BanDetailsDialog } from './ban-details-dialog'
import { LiftBanDialog } from './ban-dialog'
import { BanState, sourceLabel } from './ban-state'
import type { Ban } from './queries'
import { bansQueryOptions } from './queries'
import type { BansSearch } from './search'
import { serversSummary } from './servers-summary'

const columnHelper = createColumnHelper<typeof listFeatures, Ban>()

const isActive = (ban: Ban): boolean => {
  return ban.liftedAt === null
}

// the name only shows when the panel already loaded this player, a lookup per
// row would cost a request each
const usePlayerName = (steamId: string | null): string | undefined => {
  const { data } = useQuery({
    ...playerQueryOptions(steamId ?? ''),
    enabled: false,
  })
  return data?.name
}

const BanPlayer = ({ ban }: { ban: Ban }): JSX.Element => {
  const name = usePlayerName(ban.steamId)
  return (
    <span className="flex min-w-0 flex-col leading-tight">
      {ban.steamId && name ? (
        <Link
          to="/players/$steamId"
          params={{ steamId: ban.steamId }}
          className="truncate font-medium hover:underline"
        >
          {name}
        </Link>
      ) : (
        ban.steamId && <SteamId steamId={ban.steamId} className="self-start" />
      )}
      <span className="truncate text-[13px] text-muted nav:hidden">
        {ban.reason}
      </span>
    </span>
  )
}

interface Props {
  search: BansSearch
  servers: Server[]
  onSortChange: (sort: ListSort<BansSearch['sort']>) => void
  className?: string
}

export const BansTable = ({
  search,
  servers,
  onSortChange,
  className,
}: Props): JSX.Element => {
  const navigate = useNavigate()
  const query = useInfiniteQuery(bansQueryOptions(search))
  const canLift = useCan({ ban: ['lift'] })
  const [details, setDetails] = useState<Ban | null>(null)
  const [lifting, setLifting] = useState<Ban | null>(null)
  const detailsName = usePlayerName(details?.steamId ?? null)
  const liftingName = usePlayerName(lifting?.steamId ?? null)
  const several = servers.length > 1

  const serverName = useMemo(() => {
    return (id: string): string => {
      return (
        servers.find((server) => {
          return server.id === id
        })?.name ?? id
      )
    }
  }, [servers])

  const columns = useMemo(() => {
    return columnHelper.columns([
      columnHelper.display({
        id: 'player',
        header: () => {
          return m.bans_column_player()
        },
        size: 190,
        meta: { className: 'max-nav:w-[48%]!' },
        cell: ({ row }) => {
          return <BanPlayer ban={row.original} />
        },
      }),
      columnHelper.display({
        id: 'reason',
        header: () => {
          return m.bans_column_reason()
        },
        size: 300,
        meta: { className: DROP },
        cell: ({ row }) => {
          return <span title={row.original.reason}>{row.original.reason}</span>
        },
      }),
      ...(several
        ? [
            columnHelper.display({
              id: 'servers',
              header: () => {
                return m.bans_column_servers()
              },
              size: 180,
              meta: { className: DROP },
              cell: ({ row }) => {
                const ban = row.original
                const entries = ban.servers
                  .map((entry) => {
                    return `${serverName(entry.serverId)}: ${
                      entry.status === 'active'
                        ? m.players_ban_active()
                        : m.players_ban_lifted()
                    }`
                  })
                  .join('\n')
                return (
                  <button
                    type="button"
                    title={entries}
                    onClick={() => {
                      setDetails(ban)
                    }}
                    className="block max-w-full truncate rounded-sm text-left hover:underline focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                  >
                    {serversSummary(ban, serverName)}
                  </button>
                )
              },
            }),
          ]
        : []),
      columnHelper.display({
        id: 'source',
        header: () => {
          return m.bans_column_source()
        },
        size: 90,
        meta: { className: cn(DROP, 'text-muted') },
        cell: ({ row }) => {
          return sourceLabel(row.original.source)
        },
      }),
      columnHelper.accessor('createdAt', {
        header: () => {
          return m.bans_column_created()
        },
        size: 200,
        meta: { className: DROP },
        cell: ({ row }) => {
          return <When iso={row.original.createdAt} />
        },
      }),
      columnHelper.display({
        id: 'state',
        header: () => {
          return m.bans_column_state()
        },
        size: 150,
        meta: { className: 'max-nav:w-[30%]!' },
        cell: ({ row }) => {
          const ban = row.original
          return (
            <span
              className="flex min-w-0 items-baseline gap-2"
              title={ban.liftReason ?? undefined}
            >
              <BanState active={isActive(ban)} />
              {ban.liftedAt && (
                <When
                  iso={ban.liftedAt}
                  short
                  className="text-[13.5px] max-nav:hidden"
                />
              )}
            </span>
          )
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
          const ban = row.original
          const items: MenuItem[] = [
            {
              label: m.bans_action_details(),
              onSelect: () => {
                setDetails(ban)
              },
            },
          ]
          const steamId = ban.steamId
          if (steamId) {
            items.push({
              label: m.bans_action_view_player(),
              onSelect: () => {
                void navigate({
                  to: '/players/$steamId',
                  params: { steamId },
                })
              },
            })
          }
          if (canLift && isActive(ban)) {
            items.push({
              label: m.bans_lift_submit(),
              onSelect: () => {
                setLifting(ban)
              },
            })
          }
          return (
            <Menu
              label={m.bans_actions_label({ name: ban.steamId ?? ban.id })}
              items={items}
            />
          )
        },
      }),
    ]) as ColumnDef<typeof listFeatures, Ban>[]
  }, [several, serverName, canLift, navigate])

  const filtered =
    search.q !== '' ||
    search.active !== undefined ||
    search.source !== undefined ||
    search.serverId !== undefined ||
    search.steamId !== undefined

  return (
    <>
      <DataTable
        label={m.nav_bans()}
        columns={columns}
        query={query}
        sort={{ sort: search.sort, order: search.order }}
        onSortChange={onSortChange}
        resetKey={JSON.stringify(search)}
        emptyMessage={filtered ? m.bans_empty_filtered() : m.bans_empty()}
        className={className}
      />
      <BanDetailsDialog
        ban={details}
        name={detailsName ?? details?.steamId ?? ''}
        servers={servers}
        onClose={() => {
          setDetails(null)
        }}
      />
      <LiftBanDialog
        banId={lifting?.id ?? null}
        name={liftingName ?? lifting?.steamId ?? ''}
        onClose={() => {
          setLifting(null)
        }}
      />
    </>
  )
}
