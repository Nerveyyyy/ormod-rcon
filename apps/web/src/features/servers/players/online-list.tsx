import {
  IconArrowBarUp,
  IconArrowsExchange,
  IconDoorExit,
  IconMessage,
  IconUser,
} from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import type { JSX } from 'react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { EmptyState } from '@/components/ui/empty-state'
import type { MenuItem } from '@/components/ui/menu'
import { Menu } from '@/components/ui/menu'
import { SteamId } from '@/components/ui/steam-id'
import { DROP, KEBAB, NUM, TABLE, TD, TH, TR } from '@/components/ui/table'
import { useServerCan } from '@/features/auth/permissions'
import { duration } from '@/lib/time'
import { cn } from '@/lib/utils'
import { m } from '@/paraglide/messages.js'
import type { PlayerAction } from '../player-dialogs'
import { PlayerActionDialogs } from '../player-dialogs'
import type { OnlinePlayer } from '../queries'
import { onlinePlayersQueryOptions } from '../queries'

interface Props {
  serverId: string
  connected: boolean
  q: string
}

const matches = (player: OnlinePlayer, q: string): boolean => {
  const needle = q.trim().toLowerCase()
  return (
    needle === '' ||
    player.name.toLowerCase().includes(needle) ||
    player.steamId.includes(needle) ||
    (player.ip ?? '').includes(needle)
  )
}

export const OnlineList = ({ serverId, connected, q }: Props): JSX.Element => {
  const navigate = useNavigate()
  const { data: players = [], isPending } = useQuery(
    onlinePlayersQueryOptions(serverId)
  )
  const canOperate =
    useServerCan(serverId, { server: ['operate'] }) && connected
  const [selected, setSelected] = useState<ReadonlySet<string>>(new Set())
  const [target, setTarget] = useState<PlayerAction | null>(null)
  const now = Date.now()

  const shown = players.filter((player) => {
    return matches(player, q)
  })
  // a player who left drops out of the selection
  const chosen = players.filter((player) => {
    return selected.has(player.steamId)
  })
  const allShown =
    shown.length > 0 &&
    shown.every((player) => {
      return selected.has(player.steamId)
    })

  const toggle = (steamId: string): void => {
    const next = new Set(selected)
    if (!next.delete(steamId)) next.add(steamId)
    setSelected(next)
  }
  const toggleAll = (): void => {
    const next = new Set(selected)
    for (const player of shown) {
      if (allShown) next.delete(player.steamId)
      else next.add(player.steamId)
    }
    setSelected(next)
  }

  const rowItems = (player: OnlinePlayer): MenuItem[] => {
    const ref = { steamId: player.steamId, name: player.name }
    const items: MenuItem[] = []
    if (canOperate && !player.joining) {
      items.push(
        {
          label: m.overview_action_message(),
          icon: IconMessage,
          onSelect: () => {
            setTarget({ action: 'message', players: [ref] })
          },
        },
        {
          label: m.overview_action_kick(),
          icon: IconDoorExit,
          onSelect: () => {
            setTarget({ action: 'kick', players: [ref] })
          },
        }
      )
      if (players.length > 1) {
        items.push({
          label: m.players_action_teleport(),
          icon: IconArrowsExchange,
          onSelect: () => {
            setTarget({ action: 'teleport', players: [ref] })
          },
        })
      }
      items.push({
        label: m.players_action_unstick(),
        icon: IconArrowBarUp,
        onSelect: () => {
          setTarget({ action: 'unstick', players: [ref] })
        },
      })
    }
    items.push({
      label: m.players_action_profile(),
      icon: IconUser,
      onSelect: () => {
        void navigate({
          to: '/players/$steamId',
          params: { steamId: player.steamId },
        })
      },
    })
    return items
  }

  if (!connected) return <EmptyState>{m.overview_offline()}</EmptyState>
  if (isPending) return <EmptyState>{m.common_loading()}</EmptyState>
  if (players.length === 0) {
    return <EmptyState>{m.overview_players_empty()}</EmptyState>
  }

  return (
    <>
      {chosen.length > 0 && (
        <section
          aria-label={m.players_bulk_label()}
          className="mb-2 flex min-h-12 flex-wrap items-center gap-2 rounded-lg bg-raised px-3 py-1.5"
        >
          <span className="mr-auto text-[14.5px] font-medium">
            {m.players_bulk_selected({ count: chosen.length })}
          </span>
          {canOperate && (
            <>
              <Button
                variant="ghost"
                size="sm"
                onClick={() => {
                  setTarget({
                    action: 'message',
                    players: chosen.map(({ steamId, name }) => {
                      return { steamId, name }
                    }),
                  })
                }}
              >
                <IconMessage aria-hidden="true" />
                {m.overview_action_message()}
              </Button>
              <Menu
                label={m.ui_more_actions()}
                items={[
                  {
                    label: m.overview_action_kick(),
                    icon: IconDoorExit,
                    danger: true,
                    onSelect: () => {
                      setTarget({
                        action: 'kick',
                        players: chosen.map(({ steamId, name }) => {
                          return { steamId, name }
                        }),
                      })
                    },
                  },
                ]}
              />
            </>
          )}
          <Button
            variant="plain"
            size="sm"
            onClick={() => {
              setSelected(new Set())
            }}
          >
            {m.players_bulk_clear()}
          </Button>
        </section>
      )}
      {shown.length === 0 ? (
        <EmptyState>{m.players_search_empty()}</EmptyState>
      ) : (
        <table
          aria-label={m.players_online_label()}
          className={cn(TABLE, 'table-fixed')}
        >
          <thead>
            <tr>
              <th scope="col" className={cn(TH, 'w-9')}>
                {canOperate && (
                  <input
                    type="checkbox"
                    aria-label={m.players_select_all()}
                    checked={allShown}
                    onChange={toggleAll}
                    className="size-4 align-middle"
                  />
                )}
              </th>
              <th scope="col" className={TH}>
                {m.common_name()}
              </th>
              <th scope="col" className={cn(TH, DROP, 'w-36')}>
                {m.overview_column_steamid()}
              </th>
              <th scope="col" className={cn(TH, DROP, 'w-36')}>
                {m.players_column_ip()}
              </th>
              <th scope="col" className={cn(TH, NUM, 'w-28')}>
                {m.home_column_online_for()}
              </th>
              <th scope="col" className={cn(TH, KEBAB)}>
                <span className="sr-only">{m.ui_actions()}</span>
              </th>
            </tr>
          </thead>
          <tbody>
            {shown.map((player) => {
              const picked = selected.has(player.steamId)
              return (
                <tr
                  key={player.steamId}
                  className={cn(TR, picked && 'bg-accent/8 hover:bg-accent/8')}
                >
                  <td className={TD}>
                    {canOperate && !player.joining && (
                      <input
                        type="checkbox"
                        aria-label={m.players_select({ name: player.name })}
                        checked={picked}
                        onChange={() => {
                          toggle(player.steamId)
                        }}
                        className="size-4 align-middle"
                      />
                    )}
                  </td>
                  <td className={TD}>
                    <Link
                      to="/players/$steamId"
                      params={{ steamId: player.steamId }}
                      className="font-medium hover:underline"
                    >
                      {player.name}
                    </Link>
                    {player.joining && (
                      <span className="ml-2 text-muted">
                        {m.players_joining()}
                      </span>
                    )}
                  </td>
                  <td className={cn(TD, DROP)}>
                    <SteamId steamId={player.steamId} />
                  </td>
                  <td className={cn(TD, DROP, 'text-muted')}>{player.ip}</td>
                  <td className={cn(TD, NUM, 'text-muted')}>
                    {duration(now - new Date(player.joinedAt).getTime())}
                  </td>
                  <td className={cn(TD, KEBAB)}>
                    <Menu
                      label={m.overview_player_actions({ name: player.name })}
                      title={player.name}
                      items={rowItems(player)}
                    />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
      <PlayerActionDialogs
        serverId={serverId}
        target={target}
        online={players.filter((player) => {
          return !player.joining
        })}
        onClose={() => {
          setTarget(null)
        }}
      />
    </>
  )
}
