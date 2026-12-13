import { useForm } from '@tanstack/react-form'
import type { JSX } from 'react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { FormError } from '@/components/ui/form-error'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { errorMessage } from '@/lib/errors'
import { m } from '@/paraglide/messages.js'
import { useVerifyBackupCode, useVerifyTotp } from './queries'

interface Props {
  onComplete: () => void
  onBack: () => void
}

export const TwoFactorForm = ({ onComplete, onBack }: Props): JSX.Element => {
  const verifyTotp = useVerifyTotp()
  const verifyBackup = useVerifyBackupCode()
  const [useBackup, setUseBackup] = useState(false)

  const error = useBackup ? verifyBackup.error : verifyTotp.error
  const pending = verifyTotp.isPending || verifyBackup.isPending

  const form = useForm({
    defaultValues: { code: '', trustDevice: false },
    onSubmit: ({ value }): void => {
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
    <form
      className="auth-form auth-form--stacked"
      onSubmit={(e) => {
        e.preventDefault()
        e.stopPropagation()
        void form.handleSubmit()
      }}
    >
      {error && <FormError className="mb-3">{errorMessage(error)}</FormError>}

      <form.Field name="code">
        {(field) => {
          return (
            <div className="auth-form-group">
              <Label htmlFor="totp-code">
                {useBackup
                  ? m.auth_twofactor_backup_label()
                  : m.auth_twofactor_code_label()}
              </Label>
              <Input
                variant="filled"
                id="totp-code"
                autoFocus
                inputMode={useBackup ? 'text' : 'numeric'}
                autoComplete="one-time-code"
                placeholder={
                  useBackup ? m.auth_twofactor_backup_placeholder() : '123456'
                }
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

      {!useBackup && (
        <form.Field name="trustDevice">
          {(field) => {
            return (
              <Label htmlFor="trust-device">
                <input
                  id="trust-device"
                  type="checkbox"
                  checked={field.state.value}
                  onBlur={field.handleBlur}
                  onChange={(e) => {
                    field.handleChange(e.target.checked)
                  }}
                />{' '}
                {m.auth_twofactor_trust_device()}
              </Label>
            )
          }}
        </form.Field>
      )}

      <Button
        type="submit"
        variant="glow"
        size="lg"
        className="mt-1 w-full"
        disabled={pending}
      >
        {pending ? m.auth_twofactor_submitting() : m.auth_twofactor_submit()}
      </Button>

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
    </form>
  )
}
