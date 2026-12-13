import { useForm } from '@tanstack/react-form'
import type { JSX } from 'react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { FormError } from '@/components/ui/form-error'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { errorMessage } from '@/lib/errors'
import { m } from '@/paraglide/messages.js'
import { useChangePassword } from './queries'

interface Props {
  onComplete: () => void
}

export const ChangePasswordForm = ({ onComplete }: Props): JSX.Element => {
  const changePassword = useChangePassword()
  const [unchanged, setUnchanged] = useState(false)

  const form = useForm({
    defaultValues: {
      currentPassword: '',
      newPassword: '',
    },
    onSubmit: ({ value }): void => {
      setUnchanged(value.newPassword === value.currentPassword)
      if (value.newPassword === value.currentPassword) return
      changePassword.mutate(value, {
        onSuccess: (): void => {
          onComplete()
        },
      })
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
      {unchanged && (
        <FormError className="mb-3">{m.error_password_unchanged()}</FormError>
      )}
      {changePassword.error && (
        <FormError className="mb-3">
          {errorMessage(changePassword.error)}
        </FormError>
      )}

      <form.Field name="currentPassword">
        {(field) => {
          return (
            <div className="auth-form-group">
              <Label htmlFor="current-password">
                {m.auth_changepassword_current_label()}
              </Label>
              <Input
                variant="filled"
                id="current-password"
                autoFocus
                type="password"
                autoComplete="current-password"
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
            <div className="auth-form-group">
              <Label htmlFor="new-password">
                {m.auth_changepassword_new_label()}
              </Label>
              <Input
                variant="filled"
                id="new-password"
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                maxLength={128}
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

      <Button
        type="submit"
        variant="glow"
        size="lg"
        className="mt-1 w-full"
        disabled={changePassword.isPending}
      >
        {changePassword.isPending
          ? m.auth_changepassword_submitting()
          : m.auth_changepassword_submit()}
      </Button>
    </form>
  )
}
