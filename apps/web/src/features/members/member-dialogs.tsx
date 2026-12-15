import { useQuery } from '@tanstack/react-query'
import type { JSX } from 'react'
import { toast } from 'sonner'
import { useAppForm } from '@/components/form/use-app-form'
import { ConfirmDialog, Dialog } from '@/components/ui/dialog'
import { EmptyState } from '@/components/ui/empty-state'
import { DialogBody } from '@/features/servers/overview/dialog-body'
import { allServersQueryOptions } from '@/features/servers/queries'
import { m } from '@/paraglide/messages.js'
import {
  serverRolesQueryOptions,
  useRemoveMember,
  useRequirePasswordChange,
  useSetServerRoles,
  useUpdateMemberRole,
} from './queries'
import type { AccessValue } from './server-access'
import { fromGrants, hiddenGrants, toGrants } from './server-access'
import { ServerAccessEditor } from './server-access-editor'

export interface Target {
  memberId: string
  name: string
  role: string
}

export type MemberAction =
  | 'access'
  | 'make-admin'
  | 'make-member'
  | 'password'
  | 'remove'

interface AccessFormProps {
  target: Target
  initial: AccessValue
  hidden: number
  onClose: () => void
}

const AccessForm = ({
  target,
  initial,
  hidden,
  onClose,
}: AccessFormProps): JSX.Element => {
  const { data: servers = [] } = useQuery(allServersQueryOptions)
  const save = useSetServerRoles()
  const form = useAppForm({
    defaultValues: { access: initial },
    onSubmit: ({ value }): void => {
      save.mutate(
        {
          memberId: target.memberId,
          items: toGrants(
            value.access,
            servers.map((server) => {
              return server.id
            })
          ),
        },
        {
          onSuccess: (): void => {
            toast.success(m.members_access_saved())
            onClose()
          },
        }
      )
    },
  })

  return (
    <form.AppForm>
      <form.Form className="space-y-5" noValidate>
        <DialogBody
          error={save.error}
          pending={save.isPending}
          submitLabel={save.isPending ? m.members_saving() : m.members_save()}
          onCancel={onClose}
        >
          {hidden > 0 && (
            <p className="text-sm text-watch">
              {m.members_access_hidden({ count: hidden })}
            </p>
          )}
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
        </DialogBody>
      </form.Form>
    </form.AppForm>
  )
}

// the member's grants, loaded only while the dialog is open
const AccessBody = ({
  target,
  onClose,
}: {
  target: Target
  onClose: () => void
}): JSX.Element => {
  const { data: grants, error } = useQuery(
    serverRolesQueryOptions(target.memberId)
  )
  if (!grants) {
    return (
      <DialogBody
        error={error}
        pending
        submitLabel={m.members_save()}
        onCancel={onClose}
      >
        <EmptyState className="py-2">{m.common_loading()}</EmptyState>
      </DialogBody>
    )
  }
  return (
    <AccessForm
      target={target}
      initial={fromGrants(grants)}
      hidden={hiddenGrants(grants)}
      onClose={onClose}
    />
  )
}

interface Props {
  action: MemberAction | null
  target: Target | null
  onClose: () => void
}

export const MemberDialogs = ({
  action,
  target,
  onClose,
}: Props): JSX.Element => {
  const update = useUpdateMemberRole()
  const requireChange = useRequirePasswordChange()
  const remove = useRemoveMember()
  const name = target?.name ?? ''
  const toAdmin = action === 'make-admin'

  return (
    <>
      <Dialog
        open={action === 'access' && target !== null}
        onClose={onClose}
        wide
        title={m.members_access_title({ name })}
        description={m.members_access_description()}
      >
        {action === 'access' && target && (
          <AccessBody target={target} onClose={onClose} />
        )}
      </Dialog>
      <ConfirmDialog
        open={(toAdmin || action === 'make-member') && target !== null}
        onClose={() => {
          onClose()
          update.reset()
        }}
        title={
          toAdmin
            ? m.members_make_admin_title({ name })
            : m.members_make_member_title({ name })
        }
        description={
          toAdmin
            ? m.members_make_admin_description()
            : m.members_make_member_description()
        }
        confirmLabel={
          toAdmin
            ? m.members_action_make_admin()
            : m.members_action_make_member()
        }
        pending={update.isPending}
        error={update.error}
        onConfirm={() => {
          if (!target) return
          update.mutate(
            { memberId: target.memberId, role: toAdmin ? 'admin' : 'member' },
            {
              onSuccess: (): void => {
                toast.success(m.members_role_changed())
                onClose()
              },
            }
          )
        }}
      />
      <ConfirmDialog
        open={action === 'password' && target !== null}
        onClose={() => {
          onClose()
          requireChange.reset()
        }}
        title={m.members_password_title({ name })}
        description={m.members_password_description()}
        confirmLabel={m.members_action_password()}
        pending={requireChange.isPending}
        error={requireChange.error}
        onConfirm={() => {
          if (!target) return
          requireChange.mutate(target.memberId, {
            onSuccess: (): void => {
              toast.success(m.members_password_required({ name }))
              onClose()
            },
          })
        }}
      />
      <ConfirmDialog
        open={action === 'remove' && target !== null}
        onClose={() => {
          onClose()
          remove.reset()
        }}
        title={m.members_remove_title({ name })}
        description={m.members_remove_description()}
        confirmLabel={m.members_action_remove()}
        pendingLabel={m.members_removing()}
        pending={remove.isPending}
        error={remove.error}
        confirmText={name}
        danger
        onConfirm={() => {
          if (!target) return
          remove.mutate(target.memberId, {
            onSuccess: (): void => {
              toast.success(m.members_removed({ name }))
              onClose()
            },
          })
        }}
      />
    </>
  )
}
