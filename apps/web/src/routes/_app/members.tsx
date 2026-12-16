import { IconUserPlus } from '@tabler/icons-react'
import {
  createFileRoute,
  redirect,
  stripSearchParams,
} from '@tanstack/react-router'
import type { JSX } from 'react'
import { useState } from 'react'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Tabs } from '@/components/ui/tabs'
import { TitleStrip } from '@/components/ui/title-strip'
import { roleCanInRoute, useCan } from '@/features/auth/permissions'
import { GameAdmins } from '@/features/members/game-admins-tab'
import { InviteDialog } from '@/features/members/invite-form'
import { MembersTable } from '@/features/members/members-table'
import { PendingInvitations } from '@/features/members/pending-invitations'
import { CommunityCrumb } from '@/features/servers/crumbs'
import { pageTitle } from '@/lib/page-title'
import { m } from '@/paraglide/messages.js'

const MembersPage = (): JSX.Element => {
  const { tab } = Route.useSearch()
  const navigate = Route.useNavigate()
  const [inviting, setInviting] = useState(false)
  const [adding, setAdding] = useState(false)
  const canInvite = useCan({ invitation: ['create'] })
  const canManageAdmins = useCan({ server: ['permissions'] })
  return (
    <>
      <TitleStrip
        title={m.members_title()}
        crumbs={[<CommunityCrumb key="community" />, m.members_title()]}
        actions={
          tab === 'members'
            ? canInvite && (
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
            : canManageAdmins && (
                <Button
                  variant="light"
                  onClick={() => {
                    setAdding(true)
                  }}
                >
                  <IconUserPlus aria-hidden="true" />
                  {m.game_admins_add()}
                </Button>
              )
        }
      />
      <div className="space-y-6 px-5 pt-4 pb-12 nav:px-10">
        <Tabs
          label={m.members_title()}
          tabs={[
            { id: 'members', label: m.members_tab_members() },
            { id: 'admins', label: m.members_tab_admins() },
          ]}
          value={tab}
          onChange={(next) => {
            void navigate({ search: { tab: next }, resetScroll: false })
          }}
        />
        {tab === 'members' ? (
          <div className="space-y-10">
            <MembersTable />
            <PendingInvitations />
          </div>
        ) : (
          <GameAdmins
            adding={adding}
            onAddClose={() => {
              setAdding(false)
            }}
          />
        )}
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
  validateSearch: z.object({
    tab: z.enum(['members', 'admins']).default('members').catch('members'),
  }),
  search: { middlewares: [stripSearchParams({ tab: 'members' })] },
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
