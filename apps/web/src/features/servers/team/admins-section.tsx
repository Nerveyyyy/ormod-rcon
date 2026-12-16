import { IconPencil, IconTrash, IconUserPlus } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import type { JSX } from 'react'
import { useState } from 'react'
import { toast } from 'sonner'
import { useAppForm } from '@/components/form/use-app-form'
import { Button } from '@/components/ui/button'
import { ConfirmDialog, Dialog } from '@/components/ui/dialog'
import { EmptyState } from '@/components/ui/empty-state'
import type { MenuItem } from '@/components/ui/menu'
import { Menu } from '@/components/ui/menu'
import { SectionHeading } from '@/components/ui/section-heading'
import { KEBAB, TABLE, TD, TH, TR } from '@/components/ui/table'
import { useIsOwner, useServerCan } from '@/features/auth/permissions'
import { isSteamId } from '@/lib/steam-id'
import { cn } from '@/lib/utils'
import { m } from '@/paraglide/messages.js'
import { DialogBody } from '../overview/dialog-body'
import { playerNamesQueryOptions } from '../players/queries'
import { PlayerCell } from './player-cell'
import type { Admin, Permission } from './queries'
import {
  adminsQueryOptions,
  PERMISSIONS,
  useRemoveAdmin,
  useSetAdmin,
} from './queries'

export const PERMISSION_LABEL = {
  operator: m.team_permission_operator,
  admin: m.team_permission_admin,
  server: m.team_permission_server,
} satisfies Record<Permission, () => string>

interface FormProps {
  serverId: string
  // the admin being changed, left out when adding one
  admin?: Admin
  onClose: () => void
}

const AdminForm = ({ serverId, admin, onClose }: FormProps): JSX.Element => {
  const setAdmin = useSetAdmin(serverId)
  const isOwner = useIsOwner()
  const form = useAppForm({
    defaultValues: {
      steamId: admin?.steamId ?? '',
      permission: admin?.permission ?? 'operator',
    },
    onSubmit: ({ value }): void => {
      setAdmin.mutate(
        {
          steamId: value.steamId.trim(),
          permission: value.permission as Permission,
        },
        {
          onSuccess: (): void => {
            toast.success(m.team_admin_saved())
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
          error={setAdmin.error}
          pending={setAdmin.isPending}
          submitLabel={m.team_save()}
          onCancel={onClose}
        >
          <form.AppField
            name="steamId"
            validators={{
              onChange: ({ value }) => {
                return isSteamId(value.trim())
                  ? undefined
                  : m.team_error_steamid()
              },
            }}
          >
            {(field) => {
              return (
                <field.TextField
                  id="admin-steamid"
                  label={m.team_field_steamid()}
                  inputClassName="bg-ground font-mono"
                  autoFocus={!admin}
                  readOnly={Boolean(admin)}
                  autoComplete="off"
                  inputMode="numeric"
                  maxLength={17}
                />
              )
            }}
          </form.AppField>
          <form.AppField name="permission">
            {(field) => {
              return (
                <field.SelectField
                  id="admin-permission"
                  label={m.team_field_permission()}
                  className="bg-ground"
                  autoFocus={Boolean(admin)}
                  options={PERMISSIONS.filter((permission) => {
                    return permission !== 'server' || isOwner
                  }).map((permission) => {
                    return {
                      value: permission,
                      label: PERMISSION_LABEL[permission](),
                    }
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
  connected: boolean
}

export const AdminsSection = ({ serverId, connected }: Props): JSX.Element => {
  const { data: admins, isPending } = useQuery(
    adminsQueryOptions(serverId, connected)
  )
  const { data: names } = useQuery(playerNamesQueryOptions(serverId))
  const canManage = useServerCan(serverId, { server: ['permissions'] })
  const isOwner = useIsOwner()
  const remove = useRemoveAdmin(serverId)
  const [dialog, setDialog] = useState<
    { kind: 'add' } | { kind: 'edit' | 'remove'; admin: Admin } | null
  >(null)
  const close = (): void => {
    setDialog(null)
  }

  const items = (admin: Admin): MenuItem[] => {
    return [
      {
        label: m.team_action_change(),
        icon: IconPencil,
        onSelect: () => {
          setDialog({ kind: 'edit', admin })
        },
      },
      {
        label: m.team_action_remove(),
        icon: IconTrash,
        danger: true,
        onSelect: () => {
          remove.reset()
          setDialog({ kind: 'remove', admin })
        },
      },
    ]
  }

  let body: JSX.Element | null = null
  if (connected && admins) {
    body =
      admins.length === 0 ? (
        <EmptyState>{m.team_admins_empty()}</EmptyState>
      ) : (
        <table
          aria-label={m.team_admins_title()}
          className={cn(TABLE, 'mt-1 table-fixed')}
        >
          <thead>
            <tr>
              <th scope="col" className={TH}>
                {m.logs_column_player()}
              </th>
              <th scope="col" className={cn(TH, 'w-28')}>
                {m.team_field_permission()}
              </th>
              {canManage && (
                <th scope="col" className={cn(TH, KEBAB)}>
                  <span className="sr-only">{m.ui_actions()}</span>
                </th>
              )}
            </tr>
          </thead>
          <tbody>
            {admins.map((admin) => {
              return (
                <tr key={admin.steamId} className={TR}>
                  <td className={TD}>
                    <PlayerCell serverId={serverId} steamId={admin.steamId} />
                  </td>
                  <td className={TD}>{PERMISSION_LABEL[admin.permission]()}</td>
                  {canManage && (
                    <td className={cn(TD, KEBAB)}>
                      {(admin.permission !== 'server' || isOwner) && (
                        <Menu
                          label={m.team_row_actions({ name: admin.steamId })}
                          items={items(admin)}
                        />
                      )}
                    </td>
                  )}
                </tr>
              )
            })}
          </tbody>
        </table>
      )
  } else if (connected && isPending) {
    body = <EmptyState>{m.common_loading()}</EmptyState>
  }

  const removing = dialog?.kind === 'remove' ? dialog.admin : null
  const removingName = removing
    ? (names?.get(removing.steamId) ?? removing.steamId)
    : ''

  return (
    <section aria-labelledby="team-admins">
      <SectionHeading
        id="team-admins"
        title={m.team_admins_title()}
        count={admins?.length}
      >
        {canManage && (
          <Button
            variant="ghost"
            size="sm"
            disabled={!connected}
            onClick={() => {
              setDialog({ kind: 'add' })
            }}
          >
            <IconUserPlus aria-hidden="true" />
            {m.team_admins_add()}
          </Button>
        )}
      </SectionHeading>
      {body}
      <Dialog
        open={dialog?.kind === 'add' || dialog?.kind === 'edit'}
        onClose={close}
        title={
          dialog?.kind === 'edit'
            ? m.team_admins_change_title()
            : m.team_admins_add_title()
        }
        description={
          dialog?.kind === 'edit' ? undefined : m.team_admins_description()
        }
      >
        <AdminForm
          serverId={serverId}
          admin={dialog?.kind === 'edit' ? dialog.admin : undefined}
          onClose={close}
        />
      </Dialog>
      <ConfirmDialog
        open={removing !== null}
        onClose={close}
        title={m.team_admins_remove_title({ name: removingName })}
        description={m.team_admins_remove_description()}
        confirmLabel={m.team_action_remove()}
        pendingLabel={m.team_removing()}
        pending={remove.isPending}
        error={remove.error}
        confirmText={removingName}
        danger
        onConfirm={() => {
          if (!removing) return
          remove.mutate(removing.steamId, {
            onSuccess: (): void => {
              toast.success(m.team_admin_removed())
              close()
            },
          })
        }}
      />
    </section>
  )
}
