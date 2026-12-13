import { useSuspenseQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import type { JSX, ReactNode } from 'react'
import { StateDot } from '@/components/ui/state-dot'
import { m } from '@/paraglide/messages.js'
import { STATE_LABEL, STATE_TONE } from './connection-state'
import { serverQueryOptions } from './queries'

export const CommunityCrumb = (): JSX.Element => {
  return <Link to="/">{m.nav_community()}</Link>
}

interface Props {
  serverId: string
  // links back to the overview, left out on the overview itself
  link?: boolean
}

export const ServerCrumb = ({ serverId, link = true }: Props): JSX.Element => {
  const { data: server } = useSuspenseQuery(serverQueryOptions(serverId))
  const state = server.status.state
  return (
    <>
      <StateDot
        tone={STATE_TONE[state]}
        label={STATE_LABEL[state]()}
        hideLabel
      />
      {link ? (
        <Link
          to="/servers/$serverId"
          params={{ serverId }}
          className="truncate"
        >
          {server.name}
        </Link>
      ) : (
        <span className="truncate">{server.name}</span>
      )}
    </>
  )
}

// Community / server / page
export const serverCrumbs = (serverId: string, page: string): ReactNode[] => {
  return [
    <CommunityCrumb key="community" />,
    <ServerCrumb key="server" serverId={serverId} />,
    page,
  ]
}
