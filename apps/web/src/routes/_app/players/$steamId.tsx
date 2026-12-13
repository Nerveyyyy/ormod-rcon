import { createFileRoute, Link } from '@tanstack/react-router'
import type { JSX } from 'react'
import { StubPage } from '@/components/layout/stub-page'
import { shortSteamId } from '@/components/ui/steam-id'
import { CommunityCrumb } from '@/features/servers/crumbs'
import { pageTitle } from '@/lib/page-title'
import { m } from '@/paraglide/messages.js'

const PlayerPage = (): JSX.Element => {
  const { steamId } = Route.useParams()
  return (
    <StubPage
      title={m.players_player_title()}
      crumbs={[
        <CommunityCrumb key="community" />,
        <Link key="players" to="/players">
          {m.nav_players()}
        </Link>,
        <span key="player" className="font-mono">
          {shortSteamId(steamId)}
        </span>,
      ]}
    />
  )
}

export const Route = createFileRoute('/_app/players/$steamId')({
  component: PlayerPage,
  head: () => {
    return { meta: [{ title: pageTitle(m.players_player_title()) }] }
  },
})
