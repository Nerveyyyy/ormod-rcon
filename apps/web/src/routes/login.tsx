import { useQueryClient } from '@tanstack/react-query'
import { createFileRoute, useNavigate } from '@tanstack/react-router'
import type { JSX } from 'react'
import { useEffect, useState } from 'react'
import { toast } from 'sonner'
import { AuthForegroundCard } from '@/components/auth/auth-foreground-card'
import { AuthLayout } from '@/components/auth/auth-layout'
import { ChangePasswordForm } from '@/features/auth/change-password-form'
import { redirectIfSignedIn } from '@/features/auth/guards'
import { sessionQueryOptions } from '@/features/auth/queries'
import { SignInForm } from '@/features/auth/sign-in-form'
import { TwoFactorForm } from '@/features/auth/two-factor-form'
import { pageTitle } from '@/lib/page-title'
import { m } from '@/paraglide/messages.js'

type Step = 'credentials' | 'changePassword'

interface LoginSearch {
  redirect?: string
  sig?: string
  step?: 'twoFactor'
}

const LoginPage = (): JSX.Element => {
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  const { redirect: redirectTo, step: searchStep } = Route.useSearch()
  const [step, setStep] = useState<Step>(() => {
    const session = queryClient.getQueryData(sessionQueryOptions.queryKey)
    return session?.user.mustChangePassword ? 'changePassword' : 'credentials'
  })

  // a guard redirect leaves the previous session's cache; clear it once the
  // old pages have unmounted. The step initialiser already read it above
  useEffect(() => {
    queryClient.clear()
  }, [queryClient])

  const finish = (): void => {
    // in an MCP sign-in better-auth answers with the next OAuth step, and its
    // client is already following it
    if (new URLSearchParams(window.location.search).has('sig')) return
    void navigate({ href: redirectTo ?? '/', replace: true })
  }

  // sign-in / 2FA have refreshed the session by now; a forced account moves to
  // the change-password step, everyone else goes through to the dashboard
  const afterAuth = (): void => {
    const session = queryClient.getQueryData(sessionQueryOptions.queryKey)
    if (session?.user.mustChangePassword) {
      setStep('changePassword')
      return
    }
    finish()
  }

  if (step === 'changePassword') {
    return (
      <AuthLayout>
        <AuthForegroundCard
          title={m.auth_changepassword_title()}
          subtitle={m.auth_changepassword_subtitle()}
        >
          <ChangePasswordForm
            onComplete={() => {
              toast.success(m.auth_changepassword_success())
              finish()
            }}
          />
        </AuthForegroundCard>
      </AuthLayout>
    )
  }

  // the URL keeps this step so Back and reload stay on it; a lost two-factor
  // cookie shows up as an error on verify, with a way back below
  if (searchStep === 'twoFactor') {
    return (
      <AuthLayout>
        <AuthForegroundCard
          title={m.auth_twofactor_title()}
          subtitle={m.auth_twofactor_subtitle()}
        >
          <TwoFactorForm
            onComplete={afterAuth}
            onBack={() => {
              void navigate({
                to: '/login',
                search: (prev) => {
                  return { ...prev, step: undefined }
                },
                replace: true,
              })
            }}
          />
        </AuthForegroundCard>
      </AuthLayout>
    )
  }

  return (
    <AuthLayout>
      <AuthForegroundCard
        title={m.auth_signin_title()}
        subtitle={m.auth_signin_subtitle()}
      >
        <SignInForm
          onTwoFactorRequired={() => {
            void navigate({
              to: '/login',
              search: (prev) => {
                return { ...prev, step: 'twoFactor' }
              },
              replace: true,
            })
          }}
          onComplete={afterAuth}
        />
      </AuthForegroundCard>
    </AuthLayout>
  )
}

export const Route = createFileRoute('/login')({
  validateSearch: (search: Record<string, unknown>): LoginSearch => {
    const target =
      typeof search.redirect === 'string' ? search.redirect : undefined
    const isInternal =
      !!target &&
      target.startsWith('/') &&
      !target.startsWith('//') &&
      new URL(target, window.location.origin).origin === window.location.origin
    return {
      redirect: isInternal ? target : undefined,
      sig: typeof search.sig === 'string' ? search.sig : undefined,
      step: search.step === 'twoFactor' ? 'twoFactor' : undefined,
    }
  },
  beforeLoad: redirectIfSignedIn,
  component: LoginPage,
  head: () => {
    return { meta: [{ title: pageTitle(m.auth_signin_submit()) }] }
  },
})
