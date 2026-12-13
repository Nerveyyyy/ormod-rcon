import type { ServerRoleGrant } from '@ormod/api/schemas/members/_memberId/server-roles'
import { IconCopy, IconX } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import type { JSX } from 'react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ConfirmDialog } from '@/components/ui/dialog'
import { Menu } from '@/components/ui/menu'
import { SectionHeading } from '@/components/ui/section-heading'
import { DROP, KEBAB, TABLE, TD, TH, TR } from '@/components/ui/table'
import { allServersQueryOptions } from '@/features/servers/queries'
import { errorMessage } from '@/lib/errors'
import { dateTime } from '@/lib/time'
import { cn } from '@/lib/utils'
import { m } from '@/paraglide/messages.js'
import { copyInviteUrl } from './invite-link'
import { pendingInvitationsQueryOptions, useCancelInvitation } from './queries'
import { accessSummary, COMMUNITY_ROLE_LABELS } from './server-access'

interface Revoking {
  id: string
  email: string
}

export const PendingInvitations = (): JSX.Element => {
  const invitations = useQuery(pendingInvitationsQueryOptions)
  const { data: servers = [] } = useQuery(allServersQueryOptions)
  const cancel = useCancelInvitation()
  const [revoking, setRevoking] = useState<Revoking | null>(null)
  const rows = invitations.data ?? []

  let body: JSX.Element
  if (invitations.isPending) {
    body = <p className="py-3 text-sm text-muted">{m.common_loading()}</p>
  } else if (invitations.isError) {
    body = (
      <div className="flex items-center gap-3 py-3 text-sm text-muted">
        <span role="alert">{errorMessage(invitations.error)}</span>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            void invitations.refetch()
          }}
        >
          {m.common_retry()}
        </Button>
      </div>
    )
  } else if (rows.length === 0) {
    body = (
      <p className="py-3 text-sm text-muted">{m.members_pending_empty()}</p>
    )
  } else {
    body = (
      <table
        aria-label={m.members_pending_title()}
        className={cn(TABLE, 'table-fixed')}
      >
        <thead>
          <tr>
            <th scope="col" className={cn(TH, 'w-[52%] max-nav:w-auto')}>
              {m.common_email()}
            </th>
            <th scope="col" className={cn(TH, 'w-[13%] max-nav:w-[92px]')}>
              {m.members_column_role()}
            </th>
            <th scope="col" className={cn(TH, DROP)}>
              {m.members_column_access()}
            </th>
            <th scope="col" className={cn(TH, DROP, 'w-[11%]')}>
              {m.members_column_expires()}
            </th>
            <th scope="col" className={cn(TH, KEBAB)}>
              <span className="sr-only">{m.ui_actions()}</span>
            </th>
          </tr>
        </thead>
        <tbody>
          {rows.map((invitation) => {
            const grants = (invitation.serverRoles ?? []) as ServerRoleGrant[]
            const summary = accessSummary(invitation.role, grants, servers)
            return (
              <tr key={invitation.id} className={TR}>
                <td className={TD}>
                  <span title={invitation.email}>{invitation.email}</span>
                </td>
                <td className={cn(TD, 'text-muted')}>
                  {(
                    COMMUNITY_ROLE_LABELS[invitation.role] ??
                    m.members_role_member
                  )()}
                </td>
                <td className={cn(TD, DROP, 'text-muted')}>
                  <span title={summary.title}>{summary.text}</span>
                </td>
                <td className={cn(TD, DROP, 'text-muted')}>
                  {dateTime(new Date(invitation.expiresAt).toISOString())}
                </td>
                <td className={cn(TD, KEBAB)}>
                  <Menu
                    label={m.members_row_actions({ name: invitation.email })}
                    title={invitation.email}
                    items={[
                      {
                        label: m.members_copy(),
                        icon: IconCopy,
                        onSelect: () => {
                          void copyInviteUrl(invitation.id)
                        },
                      },
                      {
                        label: m.members_revoke(),
                        icon: IconX,
                        danger: true,
                        onSelect: () => {
                          cancel.reset()
                          setRevoking({
                            id: invitation.id,
                            email: invitation.email,
                          })
                        },
                      },
                    ]}
                  />
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    )
  }

  return (
    <section aria-labelledby="members-pending" className="space-y-1">
      <SectionHeading
        id="members-pending"
        title={m.members_pending_title()}
        count={rows.length > 0 ? rows.length : undefined}
      />
      {body}
      <ConfirmDialog
        open={revoking !== null}
        onClose={() => {
          setRevoking(null)
        }}
        title={m.members_revoke_title({ email: revoking?.email ?? '' })}
        description={m.members_revoke_description()}
        confirmLabel={m.members_revoke()}
        pending={cancel.isPending}
        error={cancel.error}
        danger
        onConfirm={() => {
          if (!revoking) return
          cancel.mutate(
            { invitationId: revoking.id },
            {
              onSuccess: () => {
                toast.success(m.members_revoked())
                setRevoking(null)
              },
            }
          )
        }}
      />
    </section>
  )
}
