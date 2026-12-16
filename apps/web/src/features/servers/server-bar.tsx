import {
  IconAdjustmentsHorizontal,
  IconLayoutDashboard,
  IconListDetails,
  IconUserShield,
  IconUsers,
} from '@tabler/icons-react'
import { useSuspenseQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import type { JSX } from 'react'
import { StateDot } from '@/components/ui/state-dot'
import { m } from '@/paraglide/messages.js'
import { STATE_LABEL, STATE_TONE } from './connection-state'
import { serverQueryOptions } from './queries'

export const SERVER_NAV = [
  {
    to: '/servers/$serverId',
    label: m.nav_server_overview,
    icon: IconLayoutDashboard,
  },
  {
    to: '/servers/$serverId/players',
    label: m.nav_server_players,
    icon: IconUsers,
  },
  {
    to: '/servers/$serverId/logs',
    label: m.nav_server_logs,
    icon: IconListDetails,
  },
  {
    to: '/servers/$serverId/team',
    label: m.nav_server_team,
    icon: IconUserShield,
  },
  {
    to: '/servers/$serverId/settings',
    label: m.nav_server_settings,
    icon: IconAdjustmentsHorizontal,
  },
] as const

export type ServerPage = (typeof SERVER_NAV)[number]['to']

interface Props {
  serverId: string
}

export const ServerBar = ({ serverId }: Props): JSX.Element => {
  const { data: server } = useSuspenseQuery(serverQueryOptions(serverId))
  const state = server.status.state
  return (
    <div className="sticky top-0 z-20 flex h-[52px] items-center gap-5 border-b border-line bg-side px-3 nav:px-10">
      {/* a phone names the server in the bar above this one */}
      <p className="hidden min-w-0 max-w-64 items-center gap-2.5 text-[14.5px] font-medium text-fg nav:flex">
        <StateDot
          tone={STATE_TONE[state]}
          label={STATE_LABEL[state]()}
          hideLabel
        />
        <span className="truncate">{server.name}</span>
      </p>
      <nav
        aria-label={m.nav_server_label({ name: server.name })}
        className="min-w-0 max-nav:flex-1 nav:shrink-0"
      >
        <ul className="flex gap-1 overflow-x-auto [scrollbar-width:none] nav:border-l nav:border-line nav:pl-4">
          {SERVER_NAV.map((item) => {
            const Icon = item.icon
            return (
              <li key={item.to} className="shrink-0 max-nav:flex-1">
                <Link
                  to={item.to}
                  params={{ serverId }}
                  activeOptions={{ exact: item.to === '/servers/$serverId' }}
                  className="group flex h-9 items-center justify-center gap-2 rounded-[7px] px-2.5 text-[14.5px] text-muted transition-colors duration-150 hover:bg-fg/4 hover:text-fg nav:px-3 [&.active]:bg-raised [&.active]:font-medium [&.active]:text-fg"
                >
                  <Icon
                    size={17}
                    aria-hidden="true"
                    className="shrink-0 text-dim transition-colors duration-150 group-hover:text-fg group-[.active]:text-accent max-nav:hidden"
                  />
                  {item.label()}
                </Link>
              </li>
            )
          })}
        </ul>
      </nav>
    </div>
  )
}
