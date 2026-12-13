import { useQuery } from '@tanstack/react-query'
import type { JSX } from 'react'
import { toast } from 'sonner'
import { useAppForm } from '@/components/form/use-app-form'
import { Dialog } from '@/components/ui/dialog'
import { useAccess } from '@/features/auth/permissions'
import {
  DialogBody,
  requiredText,
} from '@/features/servers/overview/dialog-body'
import { allServersQueryOptions } from '@/features/servers/queries'
import { m } from '@/paraglide/messages.js'
import { useBanPlayer, useLiftBan } from './queries'

interface Target {
  steamId: string
  name: string
}

interface FormProps {
  player: Target
  onClose: () => void
}

const BanForm = ({ player, onClose }: FormProps): JSX.Element => {
  const { data: servers = [] } = useQuery(allServersQueryOptions)
  const ban = useBanPlayer()
  const access = useAccess()
  const permission = { ban: ['create'] } as const
  const all = access.canAll(permission)
  const choices = all ? servers : access.serversWhere(permission)
  const form = useAppForm({
    defaultValues: {
      reason: '',
      scope: (all ? 'all' : 'servers') as 'all' | 'servers',
      serverIds: all
        ? ([] as string[])
        : choices.map((server) => {
            return server.id
          }),
    },
    onSubmit: ({ value }): void => {
      ban.mutate(
        {
          steamId: player.steamId,
          reason: value.reason.trim(),
          ...(value.scope === 'servers'
            ? { scope: 'servers', serverIds: value.serverIds }
            : { scope: 'all' }),
        },
        {
          onSuccess: (result): void => {
            const failed = result.failedServerIds.map((id) => {
              return (
                servers.find((server) => {
                  return server.id === id
                })?.name ?? id
              )
            })
            if (failed.length > 0) {
              toast.warning(
                m.bans_banned_partly({
                  name: player.name,
                  servers: failed.join(', '),
                })
              )
            } else toast.success(m.bans_banned({ name: player.name }))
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
          error={ban.error}
          pending={ban.isPending}
          submitLabel={m.bans_ban_submit()}
          danger
          onCancel={onClose}
        >
          <form.AppField
            name="reason"
            validators={{ onChange: requiredText(500, m.bans_error_reason()) }}
          >
            {(field) => {
              return (
                <field.TextField
                  id="ban-reason"
                  label={m.bans_field_reason()}
                  hint={m.bans_reason_hint()}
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
                        id="ban-scope"
                        label={m.bans_field_scope()}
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

interface Props {
  // the player to ban, the dialog is closed while it is null
  player: Target | null
  onClose: () => void
}

export const BanDialog = ({ player, onClose }: Props): JSX.Element => {
  return (
    <Dialog
      open={player !== null}
      onClose={onClose}
      title={m.bans_ban_title({ name: player?.name ?? '' })}
      description={m.bans_ban_description()}
    >
      {player && <BanForm player={player} onClose={onClose} />}
    </Dialog>
  )
}

interface LiftFormProps {
  banId: string
  onClose: () => void
}

const LiftForm = ({ banId, onClose }: LiftFormProps): JSX.Element => {
  const lift = useLiftBan()
  const form = useAppForm({
    defaultValues: { reason: '' },
    onSubmit: ({ value }): void => {
      lift.mutate(
        { banId, reason: value.reason.trim() || undefined },
        {
          onSuccess: (result): void => {
            if (result.failedServerIds.length > 0) {
              toast.warning(
                m.bans_lifted_partly({ count: result.failedServerIds.length })
              )
            } else toast.success(m.bans_lifted())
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
          error={lift.error}
          pending={lift.isPending}
          submitLabel={m.bans_lift_submit()}
          onCancel={onClose}
        >
          <form.AppField name="reason">
            {(field) => {
              return (
                <field.TextField
                  id="lift-reason"
                  label={m.bans_field_reason()}
                  hint={m.bans_lift_reason_hint()}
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

interface LiftProps {
  banId: string | null
  name: string
  onClose: () => void
}

export const LiftBanDialog = ({
  banId,
  name,
  onClose,
}: LiftProps): JSX.Element => {
  return (
    <Dialog
      open={banId !== null}
      onClose={onClose}
      title={m.bans_lift_title({ name })}
      description={m.bans_lift_description()}
    >
      {banId && <LiftForm banId={banId} onClose={onClose} />}
    </Dialog>
  )
}
