import {
  IconArrowBarUp,
  IconArrowsExchange,
  IconBan,
  IconDoorExit,
  IconEye,
  IconEyeOff,
  IconMessage,
  IconMessageCheck,
  IconMessageOff,
  IconPencil,
  IconUser,
} from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import type { JSX } from 'react'
import { toast } from 'sonner'
import { useAppForm } from '@/components/form/use-app-form'
import { ConfirmDialog, Dialog } from '@/components/ui/dialog'
import { EmptyState } from '@/components/ui/empty-state'
import type { MenuItem } from '@/components/ui/menu'
import { useAccess } from '@/features/auth/permissions'
import { BanDialog } from '@/features/bans/ban-dialog'
import { useAllServers } from '@/features/servers/order'
import {
  DialogBody,
  requiredText,
} from '@/features/servers/overview/dialog-body'
import { PlayerActionDialogs as ServerPlayerDialogs } from '@/features/servers/player-dialogs'
import { onlinePlayersQueryOptions } from '@/features/servers/queries'
import { m } from '@/paraglide/messages.js'
import { MuteDialog } from './mute-dialog'
import type { Watched } from './queries'
import {
  useUnmutePlayer,
  useUnwatchPlayer,
  useWatchPlayer,
  watchQueryOptions,
} from './queries'

export type ProfileAction =
  | 'profile'
  | 'message'
  | 'kick'
  | 'teleport'
  | 'unstick'
  | 'watch'
  | 'unwatch'
  | 'ban'
  | 'mute'
  | 'unmute'

interface MenuOptions {
  // on a server right now, so the game commands apply
  online: boolean
  watched: boolean
  // message, kick, teleport and unstick
  canOperate: boolean
  canWatch: boolean
  canBan: boolean
  // a profile only: the mute actions, and whether they are muted anywhere
  canMute?: boolean
  muted?: boolean
  // a list row links to the profile from its menu
  withProfile?: boolean
}

export const playerMenuItems = (
  {
    online,
    watched,
    canOperate,
    canWatch,
    canBan,
    canMute = false,
    muted = false,
    withProfile = false,
  }: MenuOptions,
  onSelect: (action: ProfileAction) => void
): MenuItem[] => {
  const item = (
    action: ProfileAction,
    label: string,
    icon: MenuItem['icon'],
    danger?: boolean
  ): MenuItem => {
    return {
      label,
      icon,
      danger,
      onSelect: () => {
        onSelect(action)
      },
    }
  }
  const items: MenuItem[] = []
  if (withProfile) {
    items.push(item('profile', m.players_action_profile(), IconUser))
  }
  if (canOperate && online) {
    items.push(
      item('message', m.overview_action_message(), IconMessage),
      item('kick', m.overview_action_kick(), IconDoorExit),
      item('teleport', m.players_action_teleport(), IconArrowsExchange),
      item('unstick', m.players_action_unstick(), IconArrowBarUp)
    )
  }
  if (canWatch) {
    if (watched) {
      items.push(
        item('watch', m.players_action_edit_watch(), IconPencil),
        item('unwatch', m.players_action_unwatch(), IconEyeOff)
      )
    } else items.push(item('watch', m.players_action_watch(), IconEye))
  }
  if (canMute) {
    items.push(item('mute', m.players_action_mute(), IconMessageOff))
    if (muted) {
      items.push(item('unmute', m.players_action_unmute(), IconMessageCheck))
    }
  }
  if (canBan) items.push(item('ban', m.overview_action_ban(), IconBan, true))
  return items
}

interface Target {
  steamId: string
  name: string
}

interface WatchFormProps {
  player: Target
  watch: Watched | null
  onClose: () => void
}

const WatchForm = ({ player, watch, onClose }: WatchFormProps): JSX.Element => {
  const servers = useAllServers()
  const save = useWatchPlayer()
  const access = useAccess()
  const permission = { server: ['operate'] } as const
  const all = access.canAll(permission)
  const choices = all ? servers : access.serversWhere(permission)
  const choiceIds = choices.map((server) => {
    return server.id
  })
  const form = useAppForm({
    defaultValues: {
      reason: watch?.reason ?? '',
      scope: (all && !watch?.serverIds.length ? 'all' : 'servers') as
        | 'all'
        | 'servers',
      serverIds: watch
        ? watch.serverIds.filter((id) => {
            return choiceIds.includes(id)
          })
        : all
          ? []
          : choiceIds,
    },
    onSubmit: ({ value }): void => {
      save.mutate(
        {
          update: watch !== null,
          steamId: player.steamId,
          reason: value.reason.trim(),
          serverIds: value.scope === 'servers' ? value.serverIds : [],
        },
        {
          onSuccess: (): void => {
            toast.success(
              watch
                ? m.players_watch_saved({ name: player.name })
                : m.players_watched({ name: player.name })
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
          error={save.error}
          pending={save.isPending}
          submitLabel={
            watch ? m.players_watch_save() : m.players_action_watch()
          }
          onCancel={onClose}
        >
          <form.AppField
            name="reason"
            validators={{
              onChange: requiredText(500, m.players_watch_error_reason()),
            }}
          >
            {(field) => {
              return (
                <field.TextField
                  id="watch-reason"
                  label={m.players_field_watch_reason()}
                  hint={m.players_watch_reason_hint()}
                  inputClassName="bg-ground"
                  autoFocus
                  autoComplete="off"
                  maxLength={500}
                />
              )
            }}
          </form.AppField>
          {choices.length > 1 && (
            <>
              {all && (
                <form.AppField name="scope">
                  {(field) => {
                    return (
                      <field.SelectField
                        id="watch-scope"
                        label={m.players_field_watch_scope()}
                        className="bg-ground"
                        options={[
                          { value: 'all', label: m.scope_all_servers() },
                          {
                            value: 'servers',
                            label: m.scope_chosen_servers(),
                          },
                        ]}
                      />
                    )
                  }}
                </form.AppField>
              )}
              <form.Subscribe
                selector={(state) => {
                  return state.values.scope
                }}
              >
                {(scope) => {
                  return (
                    scope === 'servers' && (
                      <form.AppField
                        name="serverIds"
                        validators={{
                          onSubmit: ({ value }) => {
                            return value.length === 0
                              ? m.scope_error_none()
                              : undefined
                          },
                        }}
                      >
                        {(field) => {
                          return (
                            <field.CheckboxGroupField
                              label={m.scope_servers()}
                              options={choices.map((server) => {
                                return { value: server.id, label: server.name }
                              })}
                            />
                          )
                        }}
                      </form.AppField>
                    )
                  )
                }}
              </form.Subscribe>
            </>
          )}
        </DialogBody>
      </form.Form>
    </form.AppForm>
  )
}

// the watch entry, loaded only while its dialog is open
const WatchDialogBody = ({
  player,
  watched,
  onClose,
}: {
  player: Target
  watched: boolean
  onClose: () => void
}): JSX.Element => {
  const { data, isPending } = useQuery({
    ...watchQueryOptions(player.steamId),
    enabled: watched,
  })
  const access = useAccess()
  if (watched && isPending) return <EmptyState>{m.common_loading()}</EmptyState>
  if (data && !access.canEvery(data.serverIds, { server: ['operate'] })) {
    return <p className="text-sm text-dim">{m.players_watch_no_access()}</p>
  }
  return <WatchForm player={player} watch={data ?? null} onClose={onClose} />
}

interface Props {
  action: ProfileAction | null
  player: Target
  // the server the player is on, for message, kick, teleport and unstick
  serverId?: string
  watched: boolean
  onClose: () => void
}

export const PlayerDialogs = ({
  action,
  player,
  serverId,
  watched,
  onClose,
}: Props): JSX.Element => {
  const unwatch = useUnwatchPlayer()
  const unmute = useUnmutePlayer(player.steamId)
  const game =
    action === 'message' ||
    action === 'kick' ||
    action === 'teleport' ||
    action === 'unstick'
  const { data: everyone = [] } = useQuery({
    ...onlinePlayersQueryOptions(serverId ?? ''),
    enabled: action === 'teleport' && serverId !== undefined,
  })
  const online = everyone.filter((entry) => {
    return !entry.joining
  })

  return (
    <>
      {serverId && (
        <ServerPlayerDialogs
          serverId={serverId}
          target={game ? { action, players: [player] } : null}
          online={online}
          onClose={onClose}
        />
      )}
      <Dialog
        open={action === 'watch'}
        onClose={onClose}
        title={
          watched
            ? m.players_watch_edit_title({ name: player.name })
            : m.players_watch_title({ name: player.name })
        }
        description={m.players_watch_description()}
      >
        {action === 'watch' && (
          <WatchDialogBody
            player={player}
            watched={watched}
            onClose={onClose}
          />
        )}
      </Dialog>
      <ConfirmDialog
        open={action === 'unwatch'}
        onClose={() => {
          onClose()
          unwatch.reset()
        }}
        title={m.players_unwatch_title({ name: player.name })}
        description={m.players_unwatch_description()}
        confirmLabel={m.players_action_unwatch()}
        pending={unwatch.isPending}
        error={unwatch.error}
        onConfirm={() => {
          unwatch.mutate(player.steamId, {
            onSuccess: (): void => {
              toast.success(m.players_unwatched({ name: player.name }))
              onClose()
            },
          })
        }}
      />
      <MuteDialog
        player={action === 'mute' ? player : null}
        onClose={onClose}
      />
      <ConfirmDialog
        open={action === 'unmute'}
        onClose={() => {
          onClose()
          unmute.reset()
        }}
        title={m.players_unmute_title({ name: player.name })}
        description={m.players_unmute_description()}
        confirmLabel={m.players_action_unmute()}
        pending={unmute.isPending}
        error={unmute.error}
        onConfirm={() => {
          unmute.mutate(
            {},
            {
              onSuccess: (): void => {
                toast.success(m.players_unmuted({ name: player.name }))
                onClose()
              },
            }
          )
        }}
      />
      <BanDialog player={action === 'ban' ? player : null} onClose={onClose} />
    </>
  )
}
