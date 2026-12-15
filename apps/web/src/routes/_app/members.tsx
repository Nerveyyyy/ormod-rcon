import { IconUserPlus } from '@tabler/icons-react'
import { createFileRoute, redirect } from '@tanstack/react-router'
import type { JSX } from 'react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { TitleStrip } from '@/components/ui/title-strip'
import { roleCanInRoute, useCan } from '@/features/auth/permissions'
import { InviteDialog } from '@/features/members/invite-form'
import { MembersTable } from '@/features/members/members-table'
import { PendingInvitations } from '@/features/members/pending-invitations'
import { CommunityCrumb } from '@/features/servers/crumbs'
import { pageTitle } from '@/lib/page-title'
import { m } from '@/paraglide/messages.js'

const MembersPage = (): JSX.Element => {
  const [inviting, setInviting] = useState(false)
  const canInvite = useCan({ invitation: ['create'] })
  return (
    <>
      <TitleStrip
        title={m.members_title()}
        crumbs={[<CommunityCrumb key="community" />, m.members_title()]}
        actions={
          canInvite && (
            <Button
              variant="light"
              onClick={() => {
                setInviting(true)
              }}
            >
              <IconUserPlus aria-hidden="true" />
              {m.members_invite()}
            </Button>
          )
        }
      />
      <div className="space-y-10 px-5 pt-6 pb-12 nav:px-10">
        <MembersTable />
        <PendingInvitations />
      </div>
      <InviteDialog
        open={inviting}
        onClose={() => {
          setInviting(false)
        }}
      />
    </>
  )
}

export const Route = createFileRoute('/_app/members')({
  beforeLoad: async ({ context }) => {
    if (
      !(await roleCanInRoute(context.queryClient, { invitation: ['create'] }))
    ) {
      throw redirect({ to: '/' })
    }
  },
  component: MembersPage,
  head: () => {
    return { meta: [{ title: pageTitle(m.members_title()) }] }
  },
})
