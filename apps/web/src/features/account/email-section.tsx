import { useStore } from '@tanstack/react-form'
import { useQuery } from '@tanstack/react-query'
import type { JSX } from 'react'
import { toast } from 'sonner'
import { useAppForm } from '@/components/form/use-app-form'
import { Button } from '@/components/ui/button'
import { FormError } from '@/components/ui/form-error'
import { SettingRow, SettingsSection } from '@/components/ui/setting-row'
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
    <SettingsSection
      title={m.account_email_title()}
      description={m.account_email_description()}
    >
      {me && (
        <SettingRow label={m.account_email_current_label()}>
          <p className="py-2 text-[14.5px] text-fg">{me.email}</p>
        </SettingRow>
      )}

      {changeEmail.error && (
        <FormError className="my-3">
          {errorMessage(changeEmail.error)}
        </FormError>
      )}

      <form.AppForm>
        <form.Form>
          <form.AppField name="newEmail">
            {(field) => {
              return (
                <field.TextField
                  id="new-email"
                  label={m.account_email_new_label()}
                  type="email"
                  autoComplete="email"
                  required
                  row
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
                  row
                />
              )
            }}
          </form.AppField>

          <Button
            type="submit"
            className="mt-4"
            disabled={changeEmail.isPending || unchanged}
          >
            {changeEmail.isPending
              ? m.account_email_submitting()
              : m.account_email_submit()}
          </Button>
        </form.Form>
      </form.AppForm>
    </SettingsSection>
  )
}
