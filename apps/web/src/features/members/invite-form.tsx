import type { JSX } from 'react'
import { useState } from 'react'
import { useAppForm } from '@/components/form/use-app-form'
import { Button } from '@/components/ui/button'
import { FormError } from '@/components/ui/form-error'
import { errorMessage } from '@/lib/errors'
import { m } from '@/paraglide/messages.js'
import { copyInviteUrl, inviteUrl } from './invite-link'
import { useInviteMember } from './queries'

export const InviteForm = (): JSX.Element => {
  const invite = useInviteMember()
  const [createdId, setCreatedId] = useState<string>()

  const form = useAppForm({
    defaultValues: { email: '', role: 'member' },
    onSubmit: ({ value, formApi }): void => {
      setCreatedId(undefined)
      invite.mutate(
        {
          email: value.email.trim(),
          role: value.role === 'admin' ? 'admin' : 'member',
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
    <section className="max-w-xl space-y-4 rounded-md border border-border bg-card p-5">
      <header className="space-y-1">
        <h2 className="text-base font-semibold text-foreground">
          {m.members_invite_title()}
        </h2>
        <p className="text-sm text-muted-foreground">
          {m.members_invite_description()}
        </p>
      </header>

      {invite.error && <FormError>{errorMessage(invite.error)}</FormError>}

      <form.AppForm>
        <form.Form className="flex items-end gap-2">
          <form.AppField name="email">
            {(field) => {
              return (
                <field.TextField
                  id="invite-email"
                  label={m.common_email()}
                  className="flex-1"
                  labelClassName="text-sm font-normal text-muted-foreground"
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
                  labelClassName="text-sm font-normal text-muted-foreground"
                >
                  <option value="member">{m.members_role_member()}</option>
                  <option value="admin">{m.members_role_admin()}</option>
                </field.SelectField>
              )
            }}
          </form.AppField>
          <Button type="submit" disabled={invite.isPending}>
            {invite.isPending
              ? m.members_invite_submitting()
              : m.members_invite_submit()}
          </Button>
        </form.Form>
      </form.AppForm>

      {createdId && (
        <div className="space-y-1">
          <div className="text-xs text-muted-foreground">
            {m.members_invite_link()}
          </div>
          <div className="flex items-center gap-2">
            <code className="block min-w-0 flex-1 font-mono text-sm break-all text-foreground select-all">
              {inviteUrl(createdId)}
            </code>
            <Button
              variant="outline"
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
