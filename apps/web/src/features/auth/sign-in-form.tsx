import {
  IconEye,
  IconEyeOff,
  IconKey,
  IconLock,
  IconMail,
} from '@tabler/icons-react'
import { useForm } from '@tanstack/react-form'
import type { JSX } from 'react'
import { useState } from 'react'
import { Turnstile, turnstileSiteKey } from '@/components/turnstile'
import { Button } from '@/components/ui/button'
import { FormError } from '@/components/ui/form-error'
import { Input } from '@/components/ui/input'
import { errorMessage } from '@/lib/errors'
import { m } from '@/paraglide/messages.js'
import { useSignIn, useSignInPasskey } from './queries'

interface Props {
  onTwoFactorRequired: () => void
  onComplete: () => void
}

export const SignInForm = ({
  onTwoFactorRequired,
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

  const form = useForm({
    defaultValues: { email: '', password: '' },
    onSubmit: ({ value }): void => {
      signIn.mutate(
        { ...value, captchaToken: captchaToken ?? undefined },
        {
          onSuccess: (data): void => {
            if (data && 'twoFactorRedirect' in data && data.twoFactorRedirect) {
              onTwoFactorRequired()
              return
            }
            onComplete()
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
    <form
      className="auth-form"
      onSubmit={(e) => {
        e.preventDefault()
        e.stopPropagation()
        void form.handleSubmit()
      }}
    >
      {error && <FormError className="mb-3">{errorMessage(error)}</FormError>}

      <form.Field name="email">
        {(field) => {
          return (
            <div className="group relative flex items-center">
              <label className="sr-only" htmlFor="login-email">
                {m.common_email()}
              </label>
              <span
                className="pointer-events-none absolute left-3 inline-flex text-[rgba(224,222,210,0.4)] transition-colors group-focus-within:text-primary"
                aria-hidden="true"
              >
                <IconMail size={16} stroke={1.75} />
              </span>
              <Input
                variant="filled"
                className="pl-10"
                id="login-email"
                type="email"
                autoComplete="email"
                placeholder={m.auth_signin_email_placeholder()}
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

      <form.Field name="password">
        {(field) => {
          return (
            <div className="group relative flex items-center">
              <label className="sr-only" htmlFor="login-password">
                {m.common_password()}
              </label>
              <span
                className="pointer-events-none absolute left-3 inline-flex text-[rgba(224,222,210,0.4)] transition-colors group-focus-within:text-primary"
                aria-hidden="true"
              >
                <IconLock size={16} stroke={1.75} />
              </span>
              <Input
                variant="filled"
                className="pr-11 pl-10"
                id="login-password"
                type={showPassword ? 'text' : 'password'}
                autoComplete="current-password"
                placeholder={m.auth_signin_password_placeholder()}
                value={field.state.value}
                onBlur={field.handleBlur}
                onChange={(e) => {
                  field.handleChange(e.target.value)
                }}
              />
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
            </div>
          )
        }}
      </form.Field>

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
        {signIn.isPending ? m.auth_signin_submitting() : m.auth_signin_submit()}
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
    </form>
  )
}
