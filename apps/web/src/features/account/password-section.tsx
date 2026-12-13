import { useForm } from '@tanstack/react-form'
import type { JSX } from 'react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { FormError } from '@/components/ui/form-error'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { useChangePassword } from '@/features/auth/queries'
import { errorMessage } from '@/lib/errors'
import { m } from '@/paraglide/messages.js'

export const PasswordSection = (): JSX.Element => {
  const changePassword = useChangePassword()
  const [same, setSame] = useState(false)

  const form = useForm({
    defaultValues: { currentPassword: '', newPassword: '' },
    onSubmit: ({ value, formApi }): void => {
      setSame(value.newPassword === value.currentPassword)
      if (value.newPassword === value.currentPassword) return
      changePassword.mutate(value, {
        onSuccess: (): void => {
          formApi.reset()
          toast.success(m.auth_changepassword_success())
        },
      })
    },
  })

  return (
    <section className="max-w-xl space-y-4 rounded-md border border-border bg-card p-5">
      <header className="space-y-1">
        <h2 className="text-base font-semibold text-foreground">
          {m.account_password_title()}
        </h2>
        <p className="text-sm text-muted-foreground">
          {m.account_password_description()}
        </p>
      </header>

      {same && <FormError>{m.account_password_same()}</FormError>}
      {changePassword.error && (
        <FormError>{errorMessage(changePassword.error)}</FormError>
      )}

      <form
        className="space-y-3"
        onSubmit={(e) => {
          e.preventDefault()
          e.stopPropagation()
          void form.handleSubmit()
        }}
      >
        <form.Field name="currentPassword">
          {(field) => {
            return (
              <div className="space-y-1">
                <Label htmlFor="current-password">
                  {m.auth_changepassword_current_label()}
                </Label>
                <Input
                  id="current-password"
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

        <form.Field name="newPassword">
          {(field) => {
            return (
              <div className="space-y-1">
                <Label htmlFor="new-password">
                  {m.auth_changepassword_new_label()}
                </Label>
                <Input
                  id="new-password"
                  type="password"
                  autoComplete="new-password"
                  required
                  minLength={8}
                  value={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(e) => {
                    setSame(false)
                    field.handleChange(e.target.value)
                  }}
                />
              </div>
            )
          }}
        </form.Field>

        <Button type="submit" disabled={changePassword.isPending}>
          {changePassword.isPending
            ? m.auth_changepassword_submitting()
            : m.auth_changepassword_submit()}
        </Button>
      </form>
    </section>
  )
}
