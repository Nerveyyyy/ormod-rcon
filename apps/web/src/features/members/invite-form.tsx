import { IconCopy } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import type { JSX } from 'react'
import { useState } from 'react'
import { useAppForm } from '@/components/form/use-app-form'
import { Button } from '@/components/ui/button'
import { Dialog, DialogActions } from '@/components/ui/dialog'
import { useIsOwner } from '@/features/auth/permissions'
import { DialogBody } from '@/features/servers/overview/dialog-body'
import { allServersQueryOptions } from '@/features/servers/queries'
import { dateTime } from '@/lib/time'
import { m } from '@/paraglide/messages.js'
import { copyInviteUrl, inviteUrl } from './invite-link'
import { useInviteMember } from './queries'
import { NO_ACCESS, toGrants } from './server-access'
import { ServerAccessEditor } from './server-access-editor'

interface Created {
  id: string
  email: string
  expiresAt: string
}

const InviteLink = ({
  created,
  onClose,
}: {
  created: Created
  onClose: () => void
}): JSX.Element => {
  return (
    <div className="space-y-4">
      <div className="space-y-1.5">
        <p className="text-sm text-muted">
          {m.members_invite_link_hint({
            email: created.email,
            date: dateTime(created.expiresAt),
          })}
        </p>
        <code className="block rounded-lg border border-line-2 bg-ground px-3 py-2.5 font-mono text-[13.5px] break-all text-fg select-all">
          {inviteUrl(created.id)}
        </code>
      </div>
      <DialogActions>
        <Button
          variant="plain"
          onClick={() => {
            void copyInviteUrl(created.id)
          }}
        >
          <IconCopy aria-hidden="true" />
          {m.members_copy()}
        </Button>
        <Button variant="light" autoFocus onClick={onClose}>
          {m.members_done()}
        </Button>
      </DialogActions>
    </div>
  )
}

interface FormProps {
  onCreated: (created: Created) => void
  onClose: () => void
}

const InviteForm = ({ onCreated, onClose }: FormProps): JSX.Element => {
  const invite = useInviteMember()
  // only the owner makes admins
  const isOwner = useIsOwner()
  const { data: servers = [] } = useQuery(allServersQueryOptions)

  const form = useAppForm({
    defaultValues: { email: '', role: 'member', access: NO_ACCESS },
    onSubmit: ({ value }): void => {
      const admin = value.role === 'admin'
      invite.mutate(
        {
          email: value.email.trim(),
          role: admin ? 'admin' : 'member',
          serverRoles: admin
            ? []
            : toGrants(
                value.access,
                servers.map((server) => {
                  return server.id
                })
              ),
        },
        {
          onSuccess: (created): void => {
            if (!created) return
            onCreated({
              id: created.id,
              email: created.email,
              expiresAt: new Date(created.expiresAt).toISOString(),
            })
          },
        }
      )
    },
  })

  return (
    <form.AppForm>
      <form.Form className="space-y-5" noValidate>
        <DialogBody
          error={invite.error}
          pending={invite.isPending}
          submitLabel={
            invite.isPending
              ? m.members_invite_submitting()
              : m.members_invite_submit()
          }
          onCancel={onClose}
        >
          <div className="grid gap-4 sm:grid-cols-[minmax(0,1fr)_180px]">
            <form.AppField name="email">
              {(field) => {
                return (
                  <field.TextField
                    id="invite-email"
                    label={m.common_email()}
                    inputClassName="bg-ground"
                    type="email"
                    autoComplete="off"
                    autoFocus
                    required
                  />
                )
              }}
            </form.AppField>
            {isOwner && (
              <form.AppField name="role">
                {(field) => {
                  return (
                    <field.SelectField
                      id="invite-role"
                      label={m.members_invite_role()}
                      className="bg-ground"
                      options={[
                        { value: 'member', label: m.members_role_member() },
                        { value: 'admin', label: m.members_role_admin() },
                      ]}
                    />
                  )
                }}
              </form.AppField>
            )}
          </div>
          <div className="space-y-2">
            <p className="text-sm font-medium text-fg">
              {m.members_invite_access()}
            </p>
            <form.Subscribe
              selector={(state) => {
                return state.values.role
              }}
            >
              {(role) => {
                if (role === 'admin') {
                  return (
                    <p className="text-sm text-muted">
                      {m.members_invite_admin_note()}
                    </p>
                  )
                }
                return (
                  <form.Field name="access">
                    {(field) => {
                      return (
                        <ServerAccessEditor
                          servers={servers}
                          value={field.state.value}
                          onChange={field.handleChange}
                        />
                      )
                    }}
                  </form.Field>
                )
              }}
            </form.Subscribe>
          </div>
        </DialogBody>
      </form.Form>
    </form.AppForm>
  )
}

interface Props {
  open: boolean
  onClose: () => void
}

export const InviteDialog = ({ open, onClose }: Props): JSX.Element => {
  const [created, setCreated] = useState<Created | null>(null)
  const close = (): void => {
    setCreated(null)
    onClose()
  }

  return (
    <Dialog
      open={open}
      onClose={close}
      wide
      title={created ? m.members_invite_link() : m.members_invite_title()}
      description={created ? undefined : m.members_invite_description()}
    >
      {created ? (
        <InviteLink created={created} onClose={close} />
      ) : (
        <InviteForm onCreated={setCreated} onClose={close} />
      )}
    </Dialog>
  )
}
