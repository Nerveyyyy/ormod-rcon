import { createFileRoute } from '@tanstack/react-router'
import type { JSX } from 'react'
import { StubPage } from '@/components/layout/stub-page'
import { CommunityCrumb } from '@/features/servers/crumbs'
import { pageTitle } from '@/lib/page-title'
import { m } from '@/paraglide/messages.js'

const PlayersPage = (): JSX.Element => {
  return (
    <StubPage
      title={m.nav_players()}
      crumbs={[<CommunityCrumb key="community" />, m.nav_players()]}
    />
  )
}

export const Route = createFileRoute('/_app/players/')({
  component: PlayersPage,
  head: () => {
    return { meta: [{ title: pageTitle(m.nav_players()) }] }
  },
})
