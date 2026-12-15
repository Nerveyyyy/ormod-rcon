import { IconKey } from '@tabler/icons-react'
import type { JSX } from 'react'
import { useState } from 'react'
import { useAppForm } from '@/components/form/use-app-form'
import { Button } from '@/components/ui/button'
import { FormError } from '@/components/ui/form-error'
import { errorMessage } from '@/lib/errors'
import { m } from '@/paraglide/messages.js'
import type { Challenge } from './queries'
import { useSignInPasskey, useVerifyBackupCode, useVerifyTotp } from './queries'

// a reloaded page no longer knows the challenge, so it offers both
interface Props extends Challenge {
  onComplete: () => void
  onBack: () => void
}

export const TwoFactorForm = ({
  passkey = true,
  trustDevice = true,
  onComplete,
  onBack,
}: Props): JSX.Element => {
  const verifyTotp = useVerifyTotp()
  const verifyBackup = useVerifyBackupCode()
  const signInPasskey = useSignInPasskey()
  const [useBackup, setUseBackup] = useState(false)

  const verifying = verifyTotp.isPending || verifyBackup.isPending
  const pending = verifying || signInPasskey.isPending
  const error =
    signInPasskey.error ?? (useBackup ? verifyBackup.error : verifyTotp.error)

  const form = useAppForm({
    defaultValues: { code: '', trustDevice: false },
    onSubmit: ({ value }): void => {
      signInPasskey.reset()
      const onSuccess = (): void => {
        onComplete()
      }
      if (useBackup) {
        verifyBackup.mutate({ code: value.code }, { onSuccess })
        return
      }
      verifyTotp.mutate(value, { onSuccess })
    },
  })

  return (
    <form.AppForm>
      <form.Form className="auth-form auth-form--stacked">
        {error && <FormError className="mb-3">{errorMessage(error)}</FormError>}

        <form.AppField name="code">
          {(field) => {
            return (
              <field.TextField
                variant="auth"
                id="totp-code"
                label={
                  useBackup
                    ? m.auth_twofactor_backup_label()
                    : m.auth_twofactor_code_label()
                }
                autoFocus
                inputMode={useBackup ? 'text' : 'numeric'}
                autoComplete="one-time-code"
                placeholder={
                  useBackup ? m.auth_twofactor_backup_placeholder() : '123456'
                }
              />
            )
          }}
        </form.AppField>

        {!useBackup && trustDevice && (
          <form.AppField name="trustDevice">
            {(field) => {
              return (
                <field.CheckboxField
                  variant="auth"
                  id="trust-device"
                  label={m.auth_twofactor_trust_device()}
                />
              )
            }}
          </form.AppField>
        )}

        <Button
          type="submit"
          variant="glow"
          size="lg"
          className="mt-1 w-full"
          disabled={pending}
        >
          {verifying
            ? m.auth_twofactor_submitting()
            : m.auth_twofactor_submit()}
        </Button>

        {passkey && (
          <Button
            type="button"
            variant="subtle"
            size="md"
            className="w-full"
            disabled={pending}
            onClick={() => {
              signInPasskey.mutate(undefined, { onSuccess: onComplete })
            }}
          >
            <IconKey size={16} stroke={1.75} aria-hidden="true" />
            {m.auth_twofactor_use_passkey()}
          </Button>
        )}

        <Button
          type="button"
          variant="muted"
          size="sm"
          onClick={() => {
            setUseBackup((v) => {
              return !v
            })
            form.setFieldValue('code', '')
          }}
        >
          {useBackup
            ? m.auth_twofactor_use_code()
            : m.auth_twofactor_use_backup()}
        </Button>

        <Button type="button" variant="muted" size="sm" onClick={onBack}>
          {m.auth_twofactor_back()}
        </Button>
      </form.Form>
    </form.AppForm>
  )
}
