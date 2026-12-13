import type { JSX } from 'react'
import { useState } from 'react'
import { toast } from 'sonner'
import { useAppForm } from '@/components/form/use-app-form'
import { Button } from '@/components/ui/button'
import { FormError } from '@/components/ui/form-error'
import { SettingsSection } from '@/components/ui/setting-row'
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
        <FormError className={auth ? 'mb-3' : 'my-3'}>
          {m.error_password_unchanged()}
        </FormError>
      )}
      {changePassword.error && (
        <FormError className={auth ? 'mb-3' : 'my-3'}>
          {errorMessage(changePassword.error)}
        </FormError>
      )}
    </>
  )

  const fieldVariant = auth ? 'auth' : 'dashboard'

  const fields = (
    <form.AppForm>
      <form.Form className={auth ? 'auth-form auth-form--stacked' : undefined}>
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
                row={!auth}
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
                row={!auth}
              />
            )
          }}
        </form.AppField>

        <Button
          type="submit"
          variant={auth ? 'glow' : undefined}
          size={auth ? 'lg' : undefined}
          className={auth ? 'mt-1 w-full' : 'mt-4'}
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
    <SettingsSection
      title={m.account_password_title()}
      description={m.account_password_description()}
    >
      {errors}
      {fields}
    </SettingsSection>
  )
}
