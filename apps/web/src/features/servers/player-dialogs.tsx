import type { JSX } from 'react'
import { toast } from 'sonner'
import { useAppForm } from '@/components/form/use-app-form'
import { Dialog } from '@/components/ui/dialog'
import { m } from '@/paraglide/messages.js'
import { useFanOut } from './bulk'
import { DialogBody, requiredText } from './overview/dialog-body'
import type { OnlinePlayer } from './queries'
import { useKickPlayer, useMessagePlayer, useTeleportPlayer } from './queries'

export interface PlayerRef {
  steamId: string
  name: string
}

export interface PlayerAction {
  action: 'message' | 'kick' | 'teleport'
  players: PlayerRef[]
}

interface FormProps {
  serverId: string
  players: PlayerRef[]
  onClose: () => void
}

const MessageForm = ({
  serverId,
  players,
  onClose,
}: FormProps): JSX.Element => {
  const send = useMessagePlayer(serverId)
  const fanOut = useFanOut(players, onClose)
  const form = useAppForm({
    defaultValues: { message: '' },
    onSubmit: async ({ value }): Promise<void> => {
      const message = value.message.trim()
      await fanOut.run(
        (player) => {
          return send.mutateAsync({ steamId: player.steamId, message })
        },
        {
          one: m.overview_messaged({ name: players[0]?.name ?? '' }),
          many: m.players_bulk_messaged({ count: players.length }),
        }
      )
    },
  })

  return (
    <form.AppForm>
      <form.Form className="space-y-4" noValidate>
        <DialogBody
          error={fanOut.error}
          pending={fanOut.pending}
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

const KickForm = ({ serverId, players, onClose }: FormProps): JSX.Element => {
  const kick = useKickPlayer(serverId)
  const fanOut = useFanOut(players, onClose)
  const form = useAppForm({
    defaultValues: { reason: '' },
    onSubmit: async ({ value }): Promise<void> => {
      const reason = value.reason.trim() || undefined
      await fanOut.run(
        (player) => {
          return kick.mutateAsync({ steamId: player.steamId, reason })
        },
        {
          one: m.overview_kicked({ name: players[0]?.name ?? '' }),
          many: m.players_bulk_kicked({ count: players.length }),
        }
      )
    },
  })

  return (
    <form.AppForm>
      <form.Form className="space-y-4" noValidate>
        <DialogBody
          error={fanOut.error}
          pending={fanOut.pending}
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

interface TeleportFormProps {
  serverId: string
  player: PlayerRef
  destinations: OnlinePlayer[]
  onClose: () => void
}

const TeleportForm = ({
  serverId,
  player,
  destinations,
  onClose,
}: TeleportFormProps): JSX.Element => {
  const teleport = useTeleportPlayer(serverId)
  const others = destinations.filter((other) => {
    return other.steamId !== player.steamId
  })
  const form = useAppForm({
    defaultValues: { to: others[0]?.steamId ?? '' },
    onSubmit: ({ value }): void => {
      const to = others.find((other) => {
        return other.steamId === value.to
      })
      teleport.mutate(
        { steamId: player.steamId, to: value.to },
        {
          onSuccess: (): void => {
            toast.success(
              m.players_teleported({ name: player.name, to: to?.name ?? '' })
            )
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
          error={teleport.error}
          pending={teleport.isPending}
          submitLabel={m.players_teleport_submit()}
          onCancel={onClose}
        >
          <form.AppField name="to">
            {(field) => {
              return (
                <field.SelectField
                  id="teleport-to"
                  label={m.players_field_teleport_to()}
                  className="bg-ground"
                  autoFocus
                  options={others.map((other) => {
                    return { value: other.steamId, label: other.name }
                  })}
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
  target: PlayerAction | null
  // who can be a teleport destination
  online: OnlinePlayer[]
  onClose: () => void
}

// the message, kick and teleport dialogs, for one player or several
export const PlayerActionDialogs = ({
  serverId,
  target,
  online,
  onClose,
}: Props): JSX.Element => {
  const players = target?.players ?? []
  const [first] = players
  const many = players.length > 1
  const label = many
    ? m.players_bulk_count({ count: players.length })
    : (first?.name ?? '')
  return (
    <>
      <Dialog
        open={target?.action === 'message'}
        onClose={onClose}
        title={m.overview_message_title({ name: label })}
        description={
          many
            ? m.players_bulk_message_description()
            : m.overview_message_description()
        }
      >
        {target && (
          <MessageForm
            serverId={serverId}
            players={players}
            onClose={onClose}
          />
        )}
      </Dialog>
      <Dialog
        open={target?.action === 'kick'}
        onClose={onClose}
        title={m.overview_kick_title({ name: label })}
        description={m.overview_kick_description()}
      >
        {target && (
          <KickForm serverId={serverId} players={players} onClose={onClose} />
        )}
      </Dialog>
      <Dialog
        open={target?.action === 'teleport'}
        onClose={onClose}
        title={m.players_teleport_title({ name: label })}
        description={m.players_teleport_description()}
      >
        {target && first && (
          <TeleportForm
            serverId={serverId}
            player={first}
            destinations={online}
            onClose={onClose}
          />
        )}
      </Dialog>
    </>
  )
}
