import type { JSX } from 'react'
import { toast } from 'sonner'
import { useAppForm } from '@/components/form/use-app-form'
import { Dialog } from '@/components/ui/dialog'
import { useAccess } from '@/features/auth/permissions'
import { useAllServers } from '@/features/servers/order'
import { DialogBody } from '@/features/servers/overview/dialog-body'
import { m } from '@/paraglide/messages.js'
import { useMutePlayer } from './queries'

interface Target {
  steamId: string
  name: string
}

interface Props {
  player: Target | null
  onClose: () => void
}

const MuteForm = ({
  player,
  onClose,
}: {
  player: Target
  onClose: () => void
}): JSX.Element => {
  const servers = useAllServers()
  const mute = useMutePlayer(player.steamId)
  const access = useAccess()
  const permission = { server: ['operate'] } as const
  const all = access.canAll(permission)
  const choices = all ? servers : access.serversWhere(permission)
  const form = useAppForm({
    defaultValues: {
      reason: '',
      scope: (all ? 'all' : 'servers') as 'all' | 'servers',
      serverIds: all
        ? []
        : choices.map((server) => {
            return server.id
          }),
    },
    onSubmit: ({ value }): void => {
      mute.mutate(
        {
          serverIds: value.scope === 'servers' ? value.serverIds : [],
          reason: value.reason.trim() || undefined,
        },
        {
          onSuccess: (): void => {
            toast.success(m.players_muted({ name: player.name }))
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
          error={mute.error}
          pending={mute.isPending}
          submitLabel={m.players_action_mute()}
          onCancel={onClose}
        >
          <form.AppField name="reason">
            {(field) => {
              return (
                <field.TextField
                  id="mute-reason"
                  label={m.players_field_mute_reason()}
                  inputClassName="bg-ground"
                  autoFocus
                  autoComplete="off"
                  maxLength={200}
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
                        id="mute-scope"
                        label={m.players_field_mute_scope()}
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

export const MuteDialog = ({ player, onClose }: Props): JSX.Element => {
  return (
    <Dialog
      open={player !== null}
      onClose={onClose}
      title={m.players_mute_title({ name: player?.name ?? '' })}
      description={m.players_mute_description()}
    >
      {player && <MuteForm player={player} onClose={onClose} />}
    </Dialog>
  )
}
