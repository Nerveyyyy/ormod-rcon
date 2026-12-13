import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import type { JSX } from 'react'
import { EmptyState } from '@/components/ui/empty-state'
import { TitleStrip } from '@/components/ui/title-strip'
import { serverCrumbs } from '@/features/servers/crumbs'
import { serverQueryOptions } from '@/features/servers/queries'
import { AdminsSection } from '@/features/servers/team/admins-section'
import { WhitelistSection } from '@/features/servers/team/whitelist-section'
import { pageTitle } from '@/lib/page-title'
import { m } from '@/paraglide/messages.js'

const Page = (): JSX.Element => {
  const { serverId } = Route.useParams()
  const { data: server } = useSuspenseQuery(serverQueryOptions(serverId))
  const connected = server.status.state === 'online'

  return (
    <>
      <TitleStrip
        title={m.nav_server_team()}
        crumbs={serverCrumbs(serverId, m.nav_server_team())}
      />
      <div className="space-y-6 px-5 pt-4 pb-12 nav:px-10">
        {!connected && <EmptyState>{m.team_offline()}</EmptyState>}
        <div className="grid gap-x-12 gap-y-10 xl:grid-cols-2">
          <AdminsSection serverId={serverId} connected={connected} />
          <WhitelistSection serverId={serverId} connected={connected} />
        </div>
      </div>
    </>
  )
}

export const Route = createFileRoute('/_app/servers/$serverId/team')({
  component: Page,
  head: () => {
    return { meta: [{ title: pageTitle(m.nav_server_team()) }] }
  },
})
