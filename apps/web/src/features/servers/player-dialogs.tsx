import type { JSX } from 'react'
import { toast } from 'sonner'
import { useAppForm } from '@/components/form/use-app-form'
import { FilterChip } from '@/components/ui/chip'
import { Dialog } from '@/components/ui/dialog'
import { FormError } from '@/components/ui/form-error'
import { ApiError } from '@/lib/api'
import { errorMessage } from '@/lib/errors'
import { m } from '@/paraglide/messages.js'
import { useFanOut } from './bulk'
import { parseCoordinate, splitPastedCoordinates } from './coordinates'
import { DialogBody, requiredText } from './overview/dialog-body'
import type { OnlinePlayer } from './queries'
import {
  useKickPlayer,
  useMessagePlayer,
  useTeleportPlayer,
  useUnstickPlayer,
} from './queries'

interface PlayerRef {
  steamId: string
  name: string
}

export interface PlayerAction {
  action: 'message' | 'kick' | 'teleport' | 'unstick'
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

// the game refuses a teleport only for a player in a vehicle
const teleportErrorMessage = (error: unknown): string => {
  return error instanceof ApiError && error.code === 'GAME_COMMAND_FAILED'
    ? m.players_teleport_refused()
    : errorMessage(error)
}

type TeleportMode = 'player' | 'coordinates'

const coordinateError = (value: string): string | undefined => {
  return parseCoordinate(value) === null
    ? m.players_teleport_error_coordinate()
    : undefined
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
    defaultValues: {
      mode: (others.length > 0 ? 'player' : 'coordinates') as TeleportMode,
      to: others[0]?.steamId ?? '',
      x: '',
      y: '',
      z: '',
    },
    onSubmit: ({ value }): void => {
      const x = parseCoordinate(value.x)
      const y = value.y.trim() === '' ? 0 : parseCoordinate(value.y)
      const z = parseCoordinate(value.z)
      const coordinates = value.mode === 'coordinates'
      if (coordinates && (x === null || y === null || z === null)) return
      const destination = others.find((other) => {
        return other.steamId === value.to
      })
      teleport.mutate(
        {
          steamId: player.steamId,
          to:
            coordinates && x !== null && y !== null && z !== null
              ? { x, y, z }
              : { steamId: value.to },
        },
        {
          onSuccess: (): void => {
            toast.success(
              coordinates
                ? m.players_teleported_coordinates({
                    name: player.name,
                    x: value.x.trim(),
                    y: value.y.trim() || '0',
                    z: value.z.trim(),
                  })
                : m.players_teleported({
                    name: player.name,
                    to: destination?.name ?? '',
                  })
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
          error={null}
          pending={teleport.isPending}
          submitLabel={m.players_teleport_submit()}
          onCancel={onClose}
        >
          {teleport.error && (
            <FormError>{teleportErrorMessage(teleport.error)}</FormError>
          )}
          <form.Field name="mode">
            {(field) => {
              return (
                <fieldset className="flex gap-1.5">
                  <legend className="sr-only">
                    {m.players_field_teleport_to()}
                  </legend>
                  <FilterChip
                    active={field.state.value === 'player'}
                    disabled={others.length === 0}
                    className="disabled:pointer-events-none disabled:opacity-50"
                    onClick={() => {
                      field.handleChange('player')
                    }}
                  >
                    {m.players_teleport_mode_player()}
                  </FilterChip>
                  <FilterChip
                    active={field.state.value === 'coordinates'}
                    onClick={() => {
                      field.handleChange('coordinates')
                    }}
                  >
                    {m.players_teleport_mode_coordinates()}
                  </FilterChip>
                </fieldset>
              )
            }}
          </form.Field>
          <form.Subscribe
            selector={(state) => {
              return state.values.mode
            }}
          >
            {(mode) => {
              return mode === 'player' ? (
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
              ) : (
                <div className="space-y-2">
                  <div className="grid grid-cols-3 gap-2">
                    <form.AppField
                      name="x"
                      validators={{
                        onChange: ({ value }) => {
                          return coordinateError(value)
                        },
                      }}
                    >
                      {(field) => {
                        return (
                          <field.TextField
                            id="teleport-x"
                            label={m.players_field_coordinate_x()}
                            inputClassName="bg-ground"
                            inputMode="decimal"
                            autoFocus
                            autoComplete="off"
                            onPaste={(event) => {
                              const pasted = splitPastedCoordinates(
                                event.clipboardData.getData('text')
                              )
                              if (!pasted) return
                              event.preventDefault()
                              form.setFieldValue('x', pasted.x)
                              form.setFieldValue('y', pasted.y)
                              form.setFieldValue('z', pasted.z)
                            }}
                          />
                        )
                      }}
                    </form.AppField>
                    <form.AppField
                      name="y"
                      validators={{
                        onChange: ({ value }) => {
                          return value.trim() === ''
                            ? undefined
                            : coordinateError(value)
                        },
                      }}
                    >
                      {(field) => {
                        return (
                          <field.TextField
                            id="teleport-y"
                            label={m.players_field_coordinate_y()}
                            inputClassName="bg-ground"
                            inputMode="decimal"
                            autoComplete="off"
                          />
                        )
                      }}
                    </form.AppField>
                    <form.AppField
                      name="z"
                      validators={{
                        onChange: ({ value }) => {
                          return coordinateError(value)
                        },
                      }}
                    >
                      {(field) => {
                        return (
                          <field.TextField
                            id="teleport-z"
                            label={m.players_field_coordinate_z()}
                            inputClassName="bg-ground"
                            inputMode="decimal"
                            autoComplete="off"
                          />
                        )
                      }}
                    </form.AppField>
                  </div>
                  <p className="text-xs text-muted">
                    {m.players_teleport_coordinates_hint()}
                  </p>
                </div>
              )
            }}
          </form.Subscribe>
        </DialogBody>
      </form.Form>
    </form.AppForm>
  )
}

interface UnstickFormProps {
  serverId: string
  player: PlayerRef
  onClose: () => void
}

const UnstickForm = ({
  serverId,
  player,
  onClose,
}: UnstickFormProps): JSX.Element => {
  const unstick = useUnstickPlayer(serverId)
  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault()
        unstick.mutate(player.steamId, {
          onSuccess: (): void => {
            toast.success(m.players_unstuck({ name: player.name }))
            onClose()
          },
        })
      }}
    >
      <DialogBody
        error={null}
        pending={unstick.isPending}
        submitLabel={m.players_action_unstick()}
        onCancel={onClose}
      >
        {unstick.error && (
          <FormError>{teleportErrorMessage(unstick.error)}</FormError>
        )}
      </DialogBody>
    </form>
  )
}

interface Props {
  serverId: string
  target: PlayerAction | null
  // who can be a teleport destination
  online: OnlinePlayer[]
  onClose: () => void
}

// the message, kick, teleport and unstick dialogs, for one player or several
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
      <Dialog
        open={target?.action === 'unstick'}
        onClose={onClose}
        title={m.players_unstick_title({ name: label })}
        description={m.players_unstick_description()}
      >
        {target && first && (
          <UnstickForm serverId={serverId} player={first} onClose={onClose} />
        )}
      </Dialog>
    </>
  )
}
