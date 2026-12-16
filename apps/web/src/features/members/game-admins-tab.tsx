import type { CommunityAdmin } from '@ormod/api/schemas/community/admins'
import { IconPencil, IconTrash, IconUserPlus } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import type { JSX } from 'react'
import { useState } from 'react'
import { toast } from 'sonner'
import { useAppForm } from '@/components/form/use-app-form'
import { ConfirmDialog, Dialog } from '@/components/ui/dialog'
import { EmptyState } from '@/components/ui/empty-state'
import type { MenuItem } from '@/components/ui/menu'
import { Menu } from '@/components/ui/menu'
import { SectionHeading } from '@/components/ui/section-heading'
import { SteamId } from '@/components/ui/steam-id'
import { KEBAB, TABLE, TD, TH, TR } from '@/components/ui/table'
import { useIsOwner } from '@/features/auth/permissions'
import { DialogBody } from '@/features/servers/overview/dialog-body'
import { allServersQueryOptions } from '@/features/servers/queries'
import { PERMISSION_LABEL } from '@/features/servers/team/admins-section'
import type { Permission } from '@/features/servers/team/queries'
import { PERMISSIONS } from '@/features/servers/team/queries'
import { errorMessage } from '@/lib/errors'
import { cn } from '@/lib/utils'
import { m } from '@/paraglide/messages.js'
import { parseSteamIds, serversSummary } from './game-admins'
import {
  gameAdminsQueryOptions,
  useRemoveGameAdmin,
  useSetGameAdmins,
} from './queries'

const LEVEL_HINT = {
  operator: m.game_admins_level_operator,
  admin: m.game_admins_level_admin,
  server: m.game_admins_level_server,
} satisfies Record<Permission, () => string>

interface FormProps {
  // the person being changed, left out when adding
  admin?: CommunityAdmin
  title: string
  description?: string
  open: boolean
  onClose: () => void
}

const AdminForm = ({
  admin,
  title,
  description,
  open,
  onClose,
}: FormProps): JSX.Element => {
  const save = useSetGameAdmins()
  const isOwner = useIsOwner()
  const form = useAppForm({
    defaultValues: {
      steamIds: admin?.steamId ?? '',
      permission: (admin?.permission ??
        admin?.servers[0]?.permission ??
        'admin') as Permission,
    },
    onSubmit: async ({ value, formApi }): Promise<void> => {
      const result = await save.mutateAsync({
        steamIds: parseSteamIds(value.steamIds).ids,
        permission: value.permission,
      })
      if (result.saved > 0) {
        toast.success(m.game_admins_saved({ count: result.saved }))
      }
      if (result.failed.length === 0) {
        dismiss()
        return
      }
      formApi.setFieldValue('steamIds', result.failed.join('\n'))
    },
  })

  const dismiss = (): void => {
    save.reset()
    form.reset()
    onClose()
  }

  return (
    <Dialog
      open={open}
      onClose={dismiss}
      title={title}
      description={description}
    >
      <form.AppForm>
        <form.Form className="space-y-4" noValidate>
          <DialogBody
            error={save.data?.error}
            pending={save.isPending}
            submitLabel={
              save.isPending ? m.game_admins_saving() : m.game_admins_submit()
            }
            onCancel={dismiss}
          >
            <form.AppField
              name="steamIds"
              validators={{
                onChange: ({ value }) => {
                  const { ids, invalid } = parseSteamIds(value)
                  if (invalid.length > 0) {
                    return m.game_admins_error_ids_bad({
                      ids: invalid.join(', '),
                    })
                  }
                  return ids.length === 0
                    ? m.game_admins_error_ids_none()
                    : undefined
                },
              }}
            >
              {(field) => {
                return (
                  <field.TextAreaField
                    id="game-admin-steamids"
                    label={m.game_admins_field_ids()}
                    hint={m.game_admins_field_ids_hint()}
                    className="bg-ground font-mono"
                    readOnly={Boolean(admin)}
                    autoFocus={!admin}
                    autoComplete="off"
                  />
                )
              }}
            </form.AppField>
            <form.AppField name="permission">
              {(field) => {
                return (
                  <field.SelectField
                    id="game-admin-level"
                    label={m.game_admins_field_level()}
                    className="bg-ground"
                    autoFocus={Boolean(admin)}
                    options={PERMISSIONS.filter((level) => {
                      return level !== 'server' || isOwner
                    }).map((level) => {
                      return {
                        value: level,
                        label: PERMISSION_LABEL[level](),
                      }
                    })}
                  />
                )
              }}
            </form.AppField>
            <form.Subscribe
              selector={(state) => {
                return state.values.permission
              }}
            >
              {(level) => {
                return (
                  <p className="text-xs text-muted">{LEVEL_HINT[level]()}</p>
                )
              }}
            </form.Subscribe>
          </DialogBody>
        </form.Form>
      </form.AppForm>
    </Dialog>
  )
}

type Dialogs = {
  kind: 'edit' | 'give' | 'remove'
  admin: CommunityAdmin
} | null

interface Props {
  adding: boolean
  onAddClose: () => void
}

const holdsServerLevel = (admin: CommunityAdmin): boolean => {
  return (
    admin.permission === 'server' ||
    admin.servers.some((entry) => {
      return entry.permission === 'server'
    })
  )
}

const heldLevels = (admin: CommunityAdmin): string => {
  return PERMISSIONS.filter((level) => {
    return admin.servers.some((entry) => {
      return entry.permission === level
    })
  })
    .map((level) => {
      return PERMISSION_LABEL[level]()
    })
    .join(', ')
}

export const GameAdmins = ({ adding, onAddClose }: Props): JSX.Element => {
  const list = useQuery(gameAdminsQueryOptions)
  const { data: servers = [] } = useQuery(allServersQueryOptions)
  const isOwner = useIsOwner()
  const remove = useRemoveGameAdmin()
  const [dialog, setDialog] = useState<Dialogs>(null)
  const close = (): void => {
    setDialog(null)
  }

  const unreached = new Set(list.data?.unreachedServerIds)
  const connected = servers
    .filter((entry) => {
      return !unreached.has(entry.id)
    })
    .map((entry) => {
      return entry.id
    })
  const serverNames = new Map(
    servers.map((entry) => {
      return [entry.id, entry.name]
    })
  )

  const items = (admin: CommunityAdmin): MenuItem[] => {
    const saved = admin.permission !== null
    return [
      {
        label: saved
          ? m.game_admins_action_change()
          : m.game_admins_action_give(),
        icon: saved ? IconPencil : IconUserPlus,
        onSelect: () => {
          setDialog({ kind: saved ? 'edit' : 'give', admin })
        },
      },
      {
        label: m.game_admins_action_remove(),
        icon: IconTrash,
        danger: true,
        onSelect: () => {
          remove.reset()
          setDialog({ kind: 'remove', admin })
        },
      },
    ]
  }

  let body: JSX.Element
  if (list.isPending) {
    body = <p className="py-3 text-sm text-muted">{m.common_loading()}</p>
  } else if (list.isError) {
    body = (
      <p role="alert" className="py-3 text-sm text-muted">
        {errorMessage(list.error)}
      </p>
    )
  } else if (list.data.items.length === 0) {
    body = <EmptyState>{m.game_admins_empty()}</EmptyState>
  } else {
    body = (
      <table
        aria-label={m.game_admins_title()}
        className={cn(TABLE, 'table-fixed')}
      >
        <thead>
          <tr>
            <th scope="col" className={TH}>
              {m.logs_column_player()}
            </th>
            <th scope="col" className={cn(TH, 'w-[30%] nav:w-[22%]')}>
              {m.game_admins_column_level()}
            </th>
            <th scope="col" className={cn(TH, 'w-[19%] nav:w-[22%]')}>
              {m.game_admins_column_servers()}
            </th>
            <th scope="col" className={cn(TH, KEBAB)}>
              <span className="sr-only">{m.ui_actions()}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {list.data.items.map((admin) => {
            const summary = serversSummary(admin, connected)
            const title =
              summary.missing.length > 0 && connected.length > 0
                ? m.game_admins_servers_differ({
                    servers: summary.missing
                      .map((id) => {
                        return serverNames.get(id) ?? id
                      })
                      .join(', '),
                  })
                : undefined
            return (
              <tr key={admin.steamId} className={TR}>
                <td className={TD}>
                  <span className="flex items-center gap-3">
                    {admin.name && (
                      <span className="truncate font-medium">{admin.name}</span>
                    )}
                    <SteamId steamId={admin.steamId} />
                  </span>
                </td>
                <td
                  className={cn(TD, admin.permission ? 'text-fg' : 'text-dim')}
                >
                  {admin.permission
                    ? PERMISSION_LABEL[admin.permission]()
                    : m.game_admins_per_server({ levels: heldLevels(admin) })}
                </td>
                <td className={cn(TD, 'text-muted')}>
                  <span title={title} className={cn(title && 'cursor-default')}>
                    {summary.text}
                  </span>
                </td>
                <td className={cn(TD, KEBAB)}>
                  {(isOwner || !holdsServerLevel(admin)) && (
                    <Menu
                      label={m.members_row_actions({
                        name: admin.name ?? admin.steamId,
                      })}
                      items={items(admin)}
                    />
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    )
  }

  const removing = dialog?.kind === 'remove' ? dialog.admin : null
  const removingName = removing ? (removing.name ?? removing.steamId) : ''
  const edited = dialog && dialog.kind !== 'remove' ? dialog : null
  const editedName = edited ? (edited.admin.name ?? edited.admin.steamId) : ''

  return (
    <section aria-labelledby="game-admins" className="space-y-1">
      <SectionHeading
        id="game-admins"
        title={m.game_admins_title()}
        count={list.data?.items.length}
      />
      {body}
      {list.data && list.data.unreachedServerIds.length > 0 && (
        <p className="pt-2 text-[13px] text-dim">
          {m.game_admins_unreached({
            count: list.data.unreachedServerIds.length,
          })}
        </p>
      )}
      <AdminForm
        key="add"
        open={adding}
        onClose={onAddClose}
        title={m.game_admins_add_title()}
        description={m.game_admins_add_description()}
      />
      <AdminForm
        key={edited?.admin.steamId ?? 'edit'}
        open={edited !== null}
        onClose={close}
        admin={edited?.admin}
        title={
          edited?.kind === 'give'
            ? m.game_admins_give_title({ name: editedName })
            : m.game_admins_change_title({ name: editedName })
        }
      />
      <ConfirmDialog
        open={removing !== null}
        onClose={close}
        title={m.game_admins_remove_title({ name: removingName })}
        description={m.game_admins_remove_description()}
        confirmLabel={m.game_admins_action_remove()}
        pendingLabel={m.team_removing()}
        pending={remove.isPending}
        error={remove.error}
        confirmText={removingName}
        danger
        onConfirm={() => {
          if (!removing) return
          remove.mutate(removing.steamId, {
            onSuccess: (): void => {
              toast.success(m.game_admins_removed())
              close()
            },
          })
        }}
      />
    </section>
  )
}
