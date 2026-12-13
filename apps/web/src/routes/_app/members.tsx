import { createFileRoute, redirect } from '@tanstack/react-router'
import type { JSX } from 'react'
import { TitleStrip } from '@/components/ui/title-strip'
import { canInRoute } from '@/features/auth/permissions'
import { InviteForm } from '@/features/members/invite-form'
import { PendingInvitations } from '@/features/members/pending-invitations'
import { CommunityCrumb } from '@/features/servers/crumbs'
import { pageTitle } from '@/lib/page-title'
import { m } from '@/paraglide/messages.js'

const MembersPage = (): JSX.Element => {
  return (
    <>
      <TitleStrip
        title={m.members_title()}
        crumbs={[<CommunityCrumb key="community" />, m.members_title()]}
      />
      <div className="space-y-6 px-5 pt-6 pb-12 nav:px-10">
        <InviteForm />
        <PendingInvitations />
      </div>
    </>
  )
}

export const Route = createFileRoute('/_app/members')({
  beforeLoad: async ({ context }) => {
    if (!(await canInRoute(context.queryClient, { invitation: ['create'] }))) {
      throw redirect({ to: '/' })
    }
  },
  component: MembersPage,
  head: () => {
    return { meta: [{ title: pageTitle(m.members_title()) }] }
  },
})
