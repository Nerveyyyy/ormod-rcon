import { createFileRoute } from '@tanstack/react-router'
import type { JSX } from 'react'
import { TitleStrip } from '@/components/ui/title-strip'
import { EmailSection } from '@/features/account/email-section'
import { McpSection } from '@/features/account/mcp-section'
import { PasskeySection } from '@/features/account/passkey-section'
import { TwoFactorSection } from '@/features/account/two-factor-section'
import { ChangePasswordForm } from '@/features/auth/change-password-form'
import { CommunityCrumb } from '@/features/servers/crumbs'
import { pageTitle } from '@/lib/page-title'
import { m } from '@/paraglide/messages.js'

const AccountPage = (): JSX.Element => {
  return (
    <>
      <TitleStrip
        title={m.common_account()}
        crumbs={[<CommunityCrumb key="community" />, m.common_account()]}
      />
      <div className="px-5 pt-4 pb-12 nav:px-10">
        <EmailSection />
        <ChangePasswordForm variant="account" />
        <PasskeySection />
        <TwoFactorSection />
        <McpSection />
      </div>
    </>
  )
}

export const Route = createFileRoute('/_app/account')({
  component: AccountPage,
  head: () => {
    return { meta: [{ title: pageTitle(m.common_account()) }] }
  },
})
