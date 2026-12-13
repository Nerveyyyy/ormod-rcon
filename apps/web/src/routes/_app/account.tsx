import { createFileRoute } from '@tanstack/react-router'
import type { JSX } from 'react'
import { EmailSection } from '@/features/account/email-section'
import { PasskeySection } from '@/features/account/passkey-section'
import { TwoFactorSection } from '@/features/account/two-factor-section'
import { ChangePasswordForm } from '@/features/auth/change-password-form'
import { pageTitle } from '@/lib/page-title'
import { m } from '@/paraglide/messages.js'

const AccountPage = (): JSX.Element => {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold text-foreground">
        {m.common_account()}
      </h1>
      <EmailSection />
      <ChangePasswordForm variant="account" />
      <PasskeySection />
      <TwoFactorSection />
    </div>
  )
}

export const Route = createFileRoute('/_app/account')({
  component: AccountPage,
  head: () => {
    return { meta: [{ title: pageTitle(m.common_account()) }] }
  },
})
