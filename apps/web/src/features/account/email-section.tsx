import { useStore } from '@tanstack/react-form'
import { useQuery } from '@tanstack/react-query'
import type { JSX } from 'react'
import { toast } from 'sonner'
import { useAppForm } from '@/components/form/use-app-form'
import { Button } from '@/components/ui/button'
import { FormError } from '@/components/ui/form-error'
import { sessionQueryOptions } from '@/features/auth/queries'
import { errorMessage } from '@/lib/errors'
import { m } from '@/paraglide/messages.js'
import { useChangeEmail } from './queries'

export const EmailSection = (): JSX.Element => {
  const me = useQuery(sessionQueryOptions).data?.user
  const changeEmail = useChangeEmail()

  const form = useAppForm({
    defaultValues: { newEmail: '', password: '' },
    onSubmit: ({ value, formApi }): void => {
      changeEmail.mutate(value, {
        onSuccess: (): void => {
          formApi.reset()
          toast.success(m.account_email_changed())
        },
      })
    },
  })

  const newEmail = useStore(form.store, (state) => {
    return state.values.newEmail.trim().toLowerCase()
  })
  const unchanged = newEmail === '' || newEmail === me?.email.toLowerCase()

  return (
    <section className="max-w-xl space-y-4 rounded-md border border-border bg-card p-5">
      <header className="space-y-1">
        <h2 className="text-base font-semibold text-foreground">
          {m.account_email_title()}
        </h2>
        <p className="text-sm text-muted-foreground">
          {m.account_email_description()}
        </p>
      </header>

      {me && (
        <p className="text-sm text-foreground">
          {m.account_email_current({ email: me.email })}
        </p>
      )}

      {changeEmail.error && (
        <FormError>{errorMessage(changeEmail.error)}</FormError>
      )}

      <form.AppForm>
        <form.Form className="space-y-3">
          <form.AppField name="newEmail">
            {(field) => {
              return (
                <field.TextField
                  id="new-email"
                  label={m.account_email_new_label()}
                  type="email"
                  autoComplete="email"
                  required
                />
              )
            }}
          </form.AppField>

          <form.AppField name="password">
            {(field) => {
              return (
                <field.TextField
                  id="email-password"
                  label={m.account_email_password_label()}
                  type="password"
                  autoComplete="current-password"
                  required
                />
              )
            }}
          </form.AppField>

          <Button type="submit" disabled={changeEmail.isPending || unchanged}>
            {changeEmail.isPending
              ? m.account_email_submitting()
              : m.account_email_submit()}
          </Button>
        </form.Form>
      </form.AppForm>
    </section>
  )
}
