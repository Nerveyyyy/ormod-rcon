import type { JSX } from 'react'
import { useState } from 'react'
import { useAppForm } from '@/components/form/use-app-form'
import { Button } from '@/components/ui/button'
import { FormError } from '@/components/ui/form-error'
import { ApiError } from '@/lib/api'
import { errorMessage } from '@/lib/errors'
import { m } from '@/paraglide/messages.js'
import { useSetup } from './queries'

interface Props {
  onComplete: () => void
  onClosed: () => void
}

export const SetupForm = ({ onComplete, onClosed }: Props): JSX.Element => {
  const setup = useSetup()
  const [mismatch, setMismatch] = useState(false)

  const form = useAppForm({
    defaultValues: {
      communityName: '',
      name: '',
      email: '',
      password: '',
      confirm: '',
    },
    onSubmit: ({ value }): void => {
      const { confirm, ...input } = value
      setMismatch(input.password !== confirm)
      if (input.password !== confirm) return
      setup.mutate(input, {
        onSuccess: onComplete,
        onError: (error): void => {
          if (error instanceof ApiError && error.statusCode === 404) onClosed()
        },
      })
    },
  })

  return (
    <form.AppForm>
      <form.Form className="auth-form auth-form--stacked">
        {mismatch && (
          <FormError className="mb-3">{m.setup_mismatch()}</FormError>
        )}
        {setup.error && (
          <FormError className="mb-3">{errorMessage(setup.error)}</FormError>
        )}

        <form.AppField name="communityName">
          {(field) => {
            return (
              <field.TextField
                variant="auth"
                id="setup-community"
                label={m.setup_community_label()}
                autoFocus
                required
                maxLength={100}
              />
            )
          }}
        </form.AppField>

        <form.AppField name="name">
          {(field) => {
            return (
              <field.TextField
                variant="auth"
                id="setup-name"
                label={m.setup_name_label()}
                autoComplete="name"
                required
                maxLength={100}
              />
            )
          }}
        </form.AppField>

        <form.AppField name="email">
          {(field) => {
            return (
              <field.TextField
                variant="auth"
                id="setup-email"
                label={m.common_email()}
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
                variant="auth"
                id="setup-password"
                label={m.common_password()}
                type="password"
                autoComplete="new-password"
                required
                minLength={8}
                maxLength={128}
              />
            )
          }}
        </form.AppField>

        <form.AppField name="confirm">
          {(field) => {
            return (
              <field.TextField
                variant="auth"
                id="setup-confirm"
                label={m.setup_confirm_label()}
                type="password"
                autoComplete="new-password"
                required
              />
            )
          }}
        </form.AppField>

        <Button
          type="submit"
          variant="glow"
          size="lg"
          className="mt-1 w-full"
          disabled={setup.isPending}
        >
          {setup.isPending ? m.setup_submitting() : m.setup_submit()}
        </Button>
      </form.Form>
    </form.AppForm>
  )
}
