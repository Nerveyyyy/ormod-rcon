import {
  IconEye,
  IconEyeOff,
  IconKey,
  IconLock,
  IconMail,
} from '@tabler/icons-react'
import type { JSX } from 'react'
import { useState } from 'react'
import { useAppForm } from '@/components/form/use-app-form'
import { Turnstile, turnstileSiteKey } from '@/components/turnstile'
import { Button } from '@/components/ui/button'
import { FormError } from '@/components/ui/form-error'
import { errorMessage } from '@/lib/errors'
import { m } from '@/paraglide/messages.js'
import type { Challenge } from './queries'
import { signInStep, useSignIn, useSignInPasskey } from './queries'

interface Props {
  onTwoFactorRequired: (challenge: Challenge) => void
  onPasskeyRequired: () => void
  onComplete: () => void
}

export const SignInForm = ({
  onTwoFactorRequired,
  onPasskeyRequired,
  onComplete,
}: Props): JSX.Element => {
  const signIn = useSignIn()
  const signInPasskey = useSignInPasskey()
  const error = signIn.error ?? signInPasskey.error
  const pending = signIn.isPending || signInPasskey.isPending
  const [showPassword, setShowPassword] = useState(false)
  const siteKey = turnstileSiteKey()
  const [captchaToken, setCaptchaToken] = useState<string | null>(null)
  const [captchaReset, setCaptchaReset] = useState(0)

  const form = useAppForm({
    defaultValues: { email: '', password: '' },
    onSubmit: ({ value }): void => {
      signIn.mutate(
        { ...value, captchaToken: captchaToken ?? undefined },
        {
          onSuccess: (data): void => {
            const result = signInStep(data)
            if (result.step === 'twoFactor') {
              onTwoFactorRequired(result.challenge)
            } else if (result.step === 'passkey') {
              onPasskeyRequired()
            } else {
              onComplete()
            }
          },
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
      <form.Form className="auth-form">
        {error && <FormError className="mb-3">{errorMessage(error)}</FormError>}

        <form.AppField name="email">
          {(field) => {
            return (
              <field.TextField
                variant="auth"
                id="login-email"
                label={m.common_email()}
                icon={<IconMail size={16} stroke={1.75} />}
                inputClassName="pl-10"
                type="email"
                autoComplete="email"
                placeholder={m.auth_signin_email_placeholder()}
              />
            )
          }}
        </form.AppField>

        <form.AppField name="password">
          {(field) => {
            return (
              <field.TextField
                variant="auth"
                id="login-password"
                label={m.common_password()}
                icon={<IconLock size={16} stroke={1.75} />}
                inputClassName="pr-11 pl-10"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder={m.auth_signin_password_placeholder()}
                trailing={
                  <Button
                    type="button"
                    variant="muted"
                    size="icon"
                    className="absolute right-2"
                    onClick={() => {
                      setShowPassword((v) => {
                        return !v
                      })
                    }}
                    aria-label={
                      showPassword
                        ? m.auth_signin_hide_password()
                        : m.auth_signin_show_password()
                    }
                    aria-pressed={showPassword}
                  >
                    {showPassword ? (
                      <IconEyeOff size={18} stroke={1.75} />
                    ) : (
                      <IconEye size={18} stroke={1.75} />
                    )}
                  </Button>
                }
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
          disabled={pending || (siteKey !== undefined && !captchaToken)}
        >
          {signIn.isPending
            ? m.auth_signin_submitting()
            : m.auth_signin_submit()}
        </Button>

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
          {m.auth_signin_passkey()}
        </Button>
      </form.Form>
    </form.AppForm>
  )
}
