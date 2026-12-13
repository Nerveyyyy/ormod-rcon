import { createFileRoute, redirect } from '@tanstack/react-router'
import type { JSX } from 'react'
import { canInRoute } from '@/features/auth/permissions'
import { InviteForm } from '@/features/members/invite-form'
import { PendingInvitations } from '@/features/members/pending-invitations'
import { pageTitle } from '@/lib/page-title'
import { m } from '@/paraglide/messages.js'

const MembersPage = (): JSX.Element => {
  return (
    <div className="space-y-6">
      <h1 className="text-2xl font-semibold text-foreground">
        {m.members_title()}
      </h1>
      <InviteForm />
      <PendingInvitations />
    </div>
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
