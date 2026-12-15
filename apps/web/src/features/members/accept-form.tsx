import type { JSX } from 'react'
import { useState } from 'react'
import { useAppForm } from '@/components/form/use-app-form'
import { Turnstile, turnstileSiteKey } from '@/components/turnstile'
import { Button } from '@/components/ui/button'
import { FormError } from '@/components/ui/form-error'
import { errorMessage } from '@/lib/errors'
import { m } from '@/paraglide/messages.js'
import { useAcceptInvitation } from './queries'

interface Props {
  invitationId: string
  email: string
  onComplete: () => void
}

export const AcceptForm = ({
  invitationId,
  email,
  onComplete,
}: Props): JSX.Element => {
  const accept = useAcceptInvitation()
  const [mismatch, setMismatch] = useState(false)
  const siteKey = turnstileSiteKey()
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const [captchaReset, setCaptchaReset] = useState(0)

  const form = useAppForm({
    defaultValues: { name: '', email, password: '', confirm: '' },
    onSubmit: ({ value }): void => {
      setMismatch(value.password !== value.confirm)
      if (value.password !== value.confirm) return
      accept.mutate(
        {
          invitationId,
          email,
          name: value.name,
          password: value.password,
          captchaToken: captchaToken ?? undefined,
        },
        {
          onSuccess: onComplete,
          onError: (): void => {
            setCaptchaToken(null)
            setCaptchaReset((n) => {
              return n + 1
            })
          },
        }
      )
    },
  })

  return (
    <form.AppForm>
      <form.Form className="auth-form auth-form--stacked">
        {mismatch && (
          <FormError className="mb-3">{m.invite_mismatch()}</FormError>
        )}
        {accept.error && (
          <FormError className="mb-3">{errorMessage(accept.error)}</FormError>
        )}

        <form.AppField name="name">
          {(field) => {
            return (
              <field.TextField
                variant="auth"
                id="invite-name"
                label={m.setup_name_label()}
                autoComplete="name"
                autoFocus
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
                id="invite-account-email"
                label={m.common_email()}
                type="email"
                readOnly
                disabled
              />
            )
          }}
        </form.AppField>

        <form.AppField name="password">
          {(field) => {
            return (
              <field.TextField
                variant="auth"
                id="invite-password"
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
                id="invite-confirm"
                label={m.setup_confirm_label()}
                type="password"
                autoComplete="new-password"
                required
              />
            )
          }}
        </form.AppField>

        {siteKey && (
          <Turnstile
            key={captchaReset}
            siteKey={siteKey}
            onToken={setCaptchaToken}
          />
        )}

        <Button
          type="submit"
          variant="glow"
          size="lg"
          className="mt-1 w-full"
          disabled={
            accept.isPending || (siteKey !== undefined && !captchaToken)
          }
        >
          {accept.isPending ? m.invite_submitting() : m.invite_submit()}
        </Button>
      </form.Form>
    </form.AppForm>
  )
}
