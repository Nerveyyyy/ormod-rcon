import type { ServerRole } from '@ormod/api/schemas/servers'
import { useQuery } from '@tanstack/react-query'
import type { JSX } from 'react'
import { useState } from 'react'
import { useAppForm } from '@/components/form/use-app-form'
import { Button } from '@/components/ui/button'
import { FormError } from '@/components/ui/form-error'
import { useCan } from '@/features/auth/permissions'
import { allServersQueryOptions } from '@/features/servers/queries'
import { errorMessage } from '@/lib/errors'
import { m } from '@/paraglide/messages.js'
import { copyInviteUrl, inviteUrl } from './invite-link'
import { useInviteMember } from './queries'

const SERVER_ROLES: ServerRole[] = ['viewer', 'moderator', 'manager']

const SERVER_ROLE_LABELS: Record<ServerRole, () => string> = {
  viewer: m.members_server_role_viewer,
  moderator: m.members_server_role_moderator,
  manager: m.members_server_role_manager,
}

const toServerRole = (value: string): ServerRole | undefined => {
  return SERVER_ROLES.find((role) => {
    return role === value
  })
}

const SERVER_ROLE_OPTIONS = SERVER_ROLES.map((role) => {
  return { value: role, label: SERVER_ROLE_LABELS[role]() }
})

const ACCESS_OPTIONS = [
  { value: 'none', label: m.members_access_none() },
  { value: 'all', label: m.members_access_all() },
  { value: 'choose', label: m.members_access_choose() },
]

export const InviteForm = (): JSX.Element => {
  const invite = useInviteMember()
  const canGrantAdmin = useCan({ community: ['update'] })
  const roleOptions = canGrantAdmin
    ? [
        { value: 'member', label: m.members_role_member() },
        { value: 'admin', label: m.members_role_admin() },
      ]
    : [{ value: 'member', label: m.members_role_member() }]
  const servers = useQuery(allServersQueryOptions)
  const [createdId, setCreatedId] = useState<string>()

  const form = useAppForm({
    defaultValues: {
      email: '',
      role: 'member',
      access: 'none',
      allRole: 'viewer',
      serverRoles: {} as Record<string, string>,
    },
    onSubmit: ({ value, formApi }): void => {
      setCreatedId(undefined)
      const allRole = toServerRole(value.allRole)
      const serverRoles =
        value.access === 'all' && allRole
          ? [{ serverId: null, role: allRole }]
          : value.access === 'choose'
            ? Object.entries(value.serverRoles).flatMap(([serverId, raw]) => {
                const role = toServerRole(raw)
                return role ? [{ serverId, role }] : []
              })
            : []
      invite.mutate(
        {
          email: value.email.trim(),
          role: value.role === 'admin' ? 'admin' : 'member',
          serverRoles,
        },
        {
          onSuccess: (created): void => {
            setCreatedId(created?.id)
            formApi.setFieldValue('email', '')
          },
        }
      )
    },
  })

  return (
    <section className="max-w-xl space-y-4 rounded-md border border-line bg-side p-5">
      <header className="space-y-1">
        <h2 className="text-base font-semibold text-fg">
          {m.members_invite_title()}
        </h2>
        <p className="text-sm text-muted">{m.members_invite_description()}</p>
      </header>

      {invite.error && <FormError>{errorMessage(invite.error)}</FormError>}

      <form.AppForm>
        <form.Form className="space-y-4">
          <div className="flex flex-wrap items-end gap-2">
            <form.AppField name="email">
              {(field) => {
                return (
                  <field.TextField
                    id="invite-email"
                    label={m.common_email()}
                    className="min-w-48 flex-1"
                    type="email"
                    autoComplete="off"
                    required
                  />
                )
              }}
            </form.AppField>
            <form.AppField name="role">
              {(field) => {
                return (
                  <field.SelectField
                    id="invite-role"
                    label={m.members_invite_role()}
                    options={roleOptions}
                  />
                )
              }}
            </form.AppField>
          </div>
          <form.AppField name="access">
            {(field) => {
              return (
                <field.SelectField
                  id="invite-access"
                  label={m.members_invite_access()}
                  options={ACCESS_OPTIONS}
                />
              )
            }}
          </form.AppField>
          <form.Subscribe
            selector={(state) => {
              return state.values.access
            }}
          >
            {(access) => {
              if (access === 'all') {
                return (
                  <form.AppField name="allRole">
                    {(field) => {
                      return (
                        <field.SelectField
                          id="invite-all-role"
                          label={m.members_access_role()}
                          options={SERVER_ROLE_OPTIONS}
                        />
                      )
                    }}
                  </form.AppField>
                )
              }
              if (access !== 'choose') return null
              const items = servers.data ?? []
              if (items.length === 0) {
                return (
                  <p className="text-sm text-muted">
                    {m.members_access_empty()}
                  </p>
                )
              }
              return (
                <div className="grid grid-cols-2 gap-2">
                  {items.map((server) => {
                    return (
                      <form.AppField
                        key={server.id}
                        name={`serverRoles.${server.id}`}
                      >
                        {(field) => {
                          return (
                            <field.SelectField
                              id={`invite-server-${server.id}`}
                              label={server.name}
                              options={[
                                {
                                  value: '',
                                  label: m.members_server_role_none(),
                                },
                                ...SERVER_ROLE_OPTIONS,
                              ]}
                            />
                          )
                        }}
                      </form.AppField>
                    )
                  })}
                </div>
              )
            }}
          </form.Subscribe>
          <Button type="submit" disabled={invite.isPending}>
            {invite.isPending
              ? m.members_invite_submitting()
              : m.members_invite_submit()}
          </Button>
        </form.Form>
      </form.AppForm>

      {createdId && (
        <div className="space-y-1">
          <div className="text-xs text-muted">{m.members_invite_link()}</div>
          <div className="flex items-center gap-2">
            <code className="block min-w-0 flex-1 font-mono text-sm break-all text-fg select-all">
              {inviteUrl(createdId)}
            </code>
            <Button
              variant="subtle"
              onClick={() => {
                void copyInviteUrl(createdId)
              }}
            >
              {m.members_copy()}
            </Button>
          </div>
        </div>
      )}
    </section>
  )
}
