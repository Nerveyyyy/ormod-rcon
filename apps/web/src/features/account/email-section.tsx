import type { JSX } from 'react'
import { useForm, useStore } from '@tanstack/react-form'
import { useQuery } from '@tanstack/react-query'
import { toast } from 'sonner'
import { m } from '@/paraglide/messages.js'
import { Button } from '@/components/ui/button'
import { FormError } from '@/components/ui/form-error'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { errorMessage } from '@/lib/errors'
import { sessionQueryOptions } from '@/features/auth/queries'
import { useChangeEmail } from './queries'

export const EmailSection = (): JSX.Element => {
  const me = useQuery(sessionQueryOptions).data?.user
  const changeEmail = useChangeEmail()

  const form = useForm({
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

      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          e.stopPropagation()
          void form.handleSubmit()
        }}
      >
        <form.Field name="newEmail">
          {(field) => {
            return (
              <div className="space-y-1">
                <Label htmlFor="new-email">{m.account_email_new_label()}</Label>
                <Input
                  id="new-email"
                  type="email"
                  autoComplete="email"
                  required
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(e) => {
                    field.handleChange(e.target.value)
                  }}
                />
              </div>
            )
          }}
        </form.Field>

        <form.Field name="password">
          {(field) => {
            return (
              <div className="space-y-1">
                <Label htmlFor="email-password">
                  {m.account_email_password_label()}
                </Label>
                <Input
                  id="email-password"
                  type="password"
                  autoComplete="current-password"
                  required
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(e) => {
                    field.handleChange(e.target.value)
                  }}
                />
              </div>
            )
          }}
        </form.Field>

        <Button type="submit" disabled={changeEmail.isPending || unchanged}>
          {changeEmail.isPending
            ? m.account_email_submitting()
            : m.account_email_submit()}
        </Button>
      </form>
    </section>
  )
}
