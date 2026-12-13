import { IconMail } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import type { JSX } from 'react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { FormError } from '@/components/ui/form-error'
import { errorMessage } from '@/lib/errors'
import { m } from '@/paraglide/messages.js'
import { copyInviteUrl } from './invite-link'
import { pendingInvitationsQueryOptions, useCancelInvitation } from './queries'

const ROLE_LABELS: Record<string, () => string> = {
  owner: m.members_role_owner,
  admin: m.members_role_admin,
  member: m.members_role_member,
}

export const PendingInvitations = (): JSX.Element => {
  const invitations = useQuery(pendingInvitationsQueryOptions)
  const cancel = useCancelInvitation()
  const [confirmingId, setConfirmingId] = useState<string>()

  const error = cancel.error ?? invitations.error

  return (
    <section className="max-w-xl space-y-4 rounded-md border border-border bg-card p-5">
      <header className="space-y-1">
        <h2 className="text-base font-semibold text-foreground">
          {m.members_pending_title()}
        </h2>
      </header>

      {error && <FormError>{errorMessage(error)}</FormError>}

      {invitations.data?.length === 0 && (
        <p className="text-sm text-muted-foreground">
          {m.members_pending_empty()}
        </p>
      )}

      {invitations.data && invitations.data.length > 0 && (
        <ul className="divide-y divide-border border-y border-border">
          {invitations.data.map((invitation) => {
            return (
              <li key={invitation.id} className="flex items-center gap-3 py-2">
                <IconMail size={16} className="text-muted-foreground" />
                <div className="min-w-0 flex-1">
                  <div className="truncate text-sm text-foreground">
                    {invitation.email}
                  </div>
                  <div className="text-xs text-muted-foreground">
                    {(ROLE_LABELS[invitation.role] ?? m.members_role_member)()}
                    {' · '}
                    {m.members_pending_expires({
                      date: new Date(invitation.expiresAt).toLocaleDateString(),
                    })}
                  </div>
                </div>
                <Button
                  variant="ghost"
                  size="sm"
                  onClick={() => {
                    void copyInviteUrl(invitation.id)
                  }}
                >
                  {m.members_copy()}
                </Button>
                {confirmingId === invitation.id ? (
                  <div className="flex gap-1">
                    <Button
                      variant="outline"
                      size="sm"
                      autoFocus
                      disabled={cancel.isPending}
                      onClick={() => {
                        cancel.mutate(
                          { invitationId: invitation.id },
                          {
                            onSuccess: () => {
                              toast.success(m.members_cancelled())
                            },
                            onSettled: () => {
                              setConfirmingId(undefined)
                            },
                          }
                        )
                      }}
                    >
                      {m.members_cancel_confirm()}
                    </Button>
                    <Button
                      variant="ghost"
                      size="sm"
                      disabled={cancel.isPending}
                      onClick={() => {
                        setConfirmingId(undefined)
                      }}
                    >
                      {m.members_cancel_keep()}
                    </Button>
                  </div>
                ) : (
                  <Button
                    variant="ghost"
                    size="sm"
                    disabled={cancel.isPending}
                    onClick={() => {
                      cancel.reset()
                      setConfirmingId(invitation.id)
                    }}
                  >
                    {m.members_cancel()}
                  </Button>
                )}
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
