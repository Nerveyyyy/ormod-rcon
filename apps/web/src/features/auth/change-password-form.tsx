import type { JSX } from 'react'
import { useState } from 'react'
import { toast } from 'sonner'
import { useAppForm } from '@/components/form/use-app-form'
import { Button } from '@/components/ui/button'
import { FormError } from '@/components/ui/form-error'
import { errorMessage } from '@/lib/errors'
import { m } from '@/paraglide/messages.js'
import { useChangePassword } from './queries'

interface Props {
  // auth is the forced change on the sign-in card, account the settings card
  variant: 'auth' | 'account'
  onComplete?: () => void
}

export const ChangePasswordForm = ({
  variant,
  onComplete,
}: Props): JSX.Element => {
  const auth = variant === 'auth'
  const changePassword = useChangePassword()
  const [unchanged, setUnchanged] = useState(false)

  const form = useAppForm({
    defaultValues: {
      currentPassword: '',
      newPassword: '',
    },
    onSubmit: ({ value, formApi }): void => {
      setUnchanged(value.newPassword === value.currentPassword)
      if (value.newPassword === value.currentPassword) return
      changePassword.mutate(value, {
        onSuccess: (): void => {
          if (auth) {
            onComplete?.()
            return
          }
          formApi.reset()
          toast.success(m.auth_changepassword_success())
        },
      })
    },
  })

  const errors = (
    <>
      {unchanged && (
        <FormError className={auth ? 'mb-3' : undefined}>
          {m.error_password_unchanged()}
        </FormError>
      )}
      {changePassword.error && (
        <FormError className={auth ? 'mb-3' : undefined}>
          {errorMessage(changePassword.error)}
        </FormError>
      )}
    </>
  )

  const fieldVariant = auth ? 'auth' : 'dashboard'

  const fields = (
    <form.AppForm>
      <form.Form
        className={auth ? 'auth-form auth-form--stacked' : 'space-y-3'}
      >
        {auth && errors}

        <form.AppField name="currentPassword">
          {(field) => {
            return (
              <field.TextField
                variant={fieldVariant}
                id="current-password"
                label={m.auth_changepassword_current_label()}
                autoFocus={auth}
                type="password"
                autoComplete="current-password"
                required
              />
            )
          }}
        </form.AppField>

        <form.AppField
          name="newPassword"
          listeners={{
            onChange: (): void => {
              setUnchanged(false)
            },
          }}
        >
          {(field) => {
            return (
              <field.TextField
                variant={fieldVariant}
                id="new-password"
                label={m.auth_changepassword_new_label()}
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                maxLength={128}
              />
            )
          }}
        </form.AppField>

        <Button
          type="submit"
          variant={auth ? 'glow' : undefined}
          size={auth ? 'lg' : undefined}
          className={auth ? 'mt-1 w-full' : undefined}
          disabled={changePassword.isPending}
        >
          {changePassword.isPending
            ? m.auth_changepassword_submitting()
            : m.auth_changepassword_submit()}
        </Button>
      </form.Form>
    </form.AppForm>
  )

  if (auth) return fields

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

      {errors}
      {fields}
    </section>
  )
}
