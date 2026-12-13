import { IconBan, IconDoorExit, IconMessage } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { Link, useNavigate } from '@tanstack/react-router'
import type { JSX } from 'react'
import { useState } from 'react'
import { toast } from 'sonner'
import { useAppForm } from '@/components/form/use-app-form'
import { Dialog } from '@/components/ui/dialog'
import { EmptyState } from '@/components/ui/empty-state'
import type { MenuItem } from '@/components/ui/menu'
import { Menu } from '@/components/ui/menu'
import { SectionHeading } from '@/components/ui/section-heading'
import { SteamId } from '@/components/ui/steam-id'
import { DROP, KEBAB, NUM, TABLE, TD, TH, TR } from '@/components/ui/table'
import { useCan } from '@/features/auth/permissions'
import { duration } from '@/lib/time'
import { cn } from '@/lib/utils'
import { m } from '@/paraglide/messages.js'
import type { OnlinePlayer } from '../queries'
import {
  onlinePlayersQueryOptions,
  useKickPlayer,
  useMessagePlayer,
} from '../queries'
import { DialogBody, requiredText } from './dialog-body'

interface FormProps {
  serverId: string
  player: OnlinePlayer
  onClose: () => void
}

const MessageForm = ({ serverId, player, onClose }: FormProps): JSX.Element => {
  const send = useMessagePlayer(serverId)
  const form = useAppForm({
    defaultValues: { message: '' },
    onSubmit: ({ value }): void => {
      send.mutate(
        { steamId: player.steamId, message: value.message.trim() },
        {
          onSuccess: (): void => {
            toast.success(m.overview_messaged({ name: player.name }))
            onClose()
          },
        }
      )
    },
  })

  return (
    <form.AppForm>
      <form.Form className="space-y-4" noValidate>
        <DialogBody
          error={send.error}
          pending={send.isPending}
          submitLabel={m.overview_message_send()}
          onCancel={onClose}
        >
          <form.AppField
            name="message"
            validators={{
              onChange: requiredText(500, m.overview_error_message()),
            }}
          >
            {(field) => {
              return (
                <field.TextField
                  id="player-message"
                  label={m.overview_field_message()}
                  inputClassName="bg-ground"
                  autoFocus
                  autoComplete="off"
                  maxLength={500}
                />
              )
            }}
          </form.AppField>
        </DialogBody>
      </form.Form>
    </form.AppForm>
  )
}

const KickForm = ({ serverId, player, onClose }: FormProps): JSX.Element => {
  const kick = useKickPlayer(serverId)
  const form = useAppForm({
    defaultValues: { reason: '' },
    onSubmit: ({ value }): void => {
      kick.mutate(
        { steamId: player.steamId, reason: value.reason.trim() || undefined },
        {
          onSuccess: (): void => {
            toast.success(m.overview_kicked({ name: player.name }))
            onClose()
          },
        }
      )
    },
  })

  return (
    <form.AppForm>
      <form.Form className="space-y-4" noValidate>
        <DialogBody
          error={kick.error}
          pending={kick.isPending}
          submitLabel={m.overview_action_kick()}
          danger
          onCancel={onClose}
        >
          <form.AppField name="reason">
            {(field) => {
              return (
                <field.TextField
                  id="kick-reason"
                  label={m.overview_field_reason()}
                  hint={m.overview_reason_hint()}
                  inputClassName="bg-ground"
                  autoFocus
                  autoComplete="off"
                  maxLength={200}
                />
              )
            }}
          </form.AppField>
        </DialogBody>
      </form.Form>
    </form.AppForm>
  )
}

interface Props {
  serverId: string
  connected: boolean
}

export const OnlinePlayers = ({ serverId, connected }: Props): JSX.Element => {
  const navigate = useNavigate()
  const { data: players = [], isPending } = useQuery(
    onlinePlayersQueryOptions(serverId)
  )
  const canOperate = useCan({ server: ['operate'] })
  const canBan = useCan({ ban: ['create'] })
  const [target, setTarget] = useState<{
    action: 'message' | 'kick'
    player: OnlinePlayer
  } | null>(null)
  const now = Date.now()
  const close = (): void => {
    setTarget(null)
  }

  const rowItems = (player: OnlinePlayer): MenuItem[] => {
    const items: MenuItem[] = []
    if (canOperate) {
      items.push(
        {
          label: m.overview_action_message(),
          icon: IconMessage,
          onSelect: () => {
            setTarget({ action: 'message', player })
          },
        },
        {
          label: m.overview_action_kick(),
          icon: IconDoorExit,
          onSelect: () => {
            setTarget({ action: 'kick', player })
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
      <Dialog
        open={target?.action === 'message'}
        onClose={close}
        title={m.overview_message_title({ name: target?.player.name ?? '' })}
        description={m.overview_message_description()}
      >
        {target && (
          <MessageForm
            serverId={serverId}
            player={target.player}
            onClose={close}
          />
        )}
      </Dialog>
      <Dialog
        open={target?.action === 'kick'}
        onClose={close}
        title={m.overview_kick_title({ name: target?.player.name ?? '' })}
        description={m.overview_kick_description()}
      >
        {target && (
          <KickForm
            serverId={serverId}
            player={target.player}
            onClose={close}
          />
        )}
      </Dialog>
    </section>
  )
}
