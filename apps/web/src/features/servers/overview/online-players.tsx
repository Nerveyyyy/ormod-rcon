import { IconBan, IconDoorExit, IconMessage } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import type { JSX } from 'react'
import { useState } from 'react'
import { EmptyState } from '@/components/ui/empty-state'
import type { MenuItem } from '@/components/ui/menu'
import { Menu } from '@/components/ui/menu'
import { SectionHeading } from '@/components/ui/section-heading'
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
}

export const OnlinePlayers = ({ serverId, connected }: Props): JSX.Element => {
  const navigate = useNavigate()
  const { data: players = [], isPending } = useQuery(
    onlinePlayersQueryOptions(serverId)
  )
  const canOperate = useServerCan(serverId, { server: ['operate'] })
  const canBan = useServerCan(serverId, { ban: ['create'] })
  const [target, setTarget] = useState<PlayerAction | null>(null)
  const now = Date.now()
  const close = (): void => {
    setTarget(null)
  }

  const rowItems = (player: OnlinePlayer): MenuItem[] => {
    const items: MenuItem[] = []
    if (canOperate && !player.joining) {
      items.push(
        {
          label: m.overview_action_message(),
          icon: IconMessage,
          onSelect: () => {
            setTarget({ action: 'message', players: [player] })
          },
        },
        {
          label: m.overview_action_kick(),
          icon: IconDoorExit,
          onSelect: () => {
            setTarget({ action: 'kick', players: [player] })
          },
        }
      )
    }
    if (canBan) {
      items.push({
        label: m.overview_action_ban(),
        icon: IconBan,
        danger: true,
        onSelect: () => {
          void navigate({
            to: '/players/$steamId',
            params: { steamId: player.steamId },
          })
        },
      })
    }
    return items
  }

  let empty: string | undefined
  if (players.length === 0) {
    if (isPending) empty = m.common_loading()
    else empty = connected ? m.overview_players_empty() : m.overview_offline()
  }

  return (
    <section aria-labelledby="overview-players">
      <SectionHeading
        id="overview-players"
        title={m.overview_players_title()}
        count={isPending ? undefined : players.length}
      />
      {empty ? (
        <EmptyState>{empty}</EmptyState>
      ) : (
        <table className={cn(TABLE, 'mt-1 table-fixed')}>
          <thead>
            <tr>
              <th scope="col" className={TH}>
                {m.common_name()}
              </th>
              <th scope="col" className={cn(TH, DROP, 'w-36')}>
                {m.overview_column_steamid()}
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
            {players.map((player) => {
              const items = rowItems(player)
              return (
                <tr key={player.steamId} className={TR}>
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
                  <td className={cn(TD, NUM, 'text-muted')}>
                    {duration(now - new Date(player.joinedAt).getTime())}
                  </td>
                  <td className={cn(TD, KEBAB)}>
                    {items.length > 0 && (
                      <Menu
                        label={m.overview_player_actions({ name: player.name })}
                        title={player.name}
                        items={items}
                      />
                    )}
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
        onClose={close}
      />
    </section>
  )
}
