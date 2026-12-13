import { createFileRoute } from '@tanstack/react-router'
import type { JSX } from 'react'
import { StubPage } from '@/components/layout/stub-page'
import { serverCrumbs } from '@/features/servers/crumbs'
import { pageTitle } from '@/lib/page-title'
import { m } from '@/paraglide/messages.js'

const Page = (): JSX.Element => {
  const { serverId } = Route.useParams()
  return (
    <StubPage
      title={m.nav_server_players()}
      crumbs={serverCrumbs(serverId, m.nav_server_players())}
    />
  )
}

export const Route = createFileRoute('/_app/servers/$serverId/players')({
  component: Page,
  head: () => {
    return { meta: [{ title: pageTitle(m.nav_server_players()) }] }
  },
})
