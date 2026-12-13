import {
  IconBan,
  IconHistory,
  IconHome,
  IconLogout,
  IconPlus,
  IconRepeat,
  IconSettings,
  IconUserCircle,
  IconUsers,
  IconUsersGroup,
} from '@tabler/icons-react'
import { Link } from '@tanstack/react-router'
import type { ComponentType, JSX } from 'react'
import { useState } from 'react'
import type { Tone } from '@/components/ui/state-dot'
import { StateDot } from '@/components/ui/state-dot'
import { useCan } from '@/features/auth/permissions'
import { cn } from '@/lib/utils'
import { m } from '@/paraglide/messages.js'

interface NavItem {
  to: string
  label: () => string
  icon: ComponentType<{ size?: number; className?: string }>
}

export const NAV = [
  {
    to: '/',
    label: m.nav_home,
    icon: IconHome,
  },
  {
    to: '/players',
    label: m.nav_players,
    icon: IconUsers,
  },
  {
    to: '/bans',
    label: m.nav_bans,
    icon: IconBan,
  },
  {
    to: '/automation',
    label: m.nav_automation,
    icon: IconRepeat,
  },
  {
    to: '/audit',
    label: m.nav_audit,
    icon: IconHistory,
  },
  {
    to: '/members',
    label: m.members_title,
    icon: IconUsersGroup,
  },
  {
    to: '/settings',
    label: m.nav_settings,
    icon: IconSettings,
  },
] as const satisfies NavItem[]

export const SERVER_NAV = [
  {
    to: '/servers/$serverId',
    label: m.nav_server_overview,
  },
  {
    to: '/servers/$serverId/players',
    label: m.nav_server_players,
  },
  {
    to: '/servers/$serverId/logs',
    label: m.nav_server_logs,
  },
  {
    to: '/servers/$serverId/team',
    label: m.nav_server_team,
  },
  {
    to: '/servers/$serverId/settings',
    label: m.nav_server_settings,
  },
] as const

export interface SidebarServer {
  id: string
  name: string
  tone: Tone
  stateLabel: string
  // online players, left out while the server is not connected
  online?: number
}

interface Props {
  community?: { name: string; logo: string | null }
  servers: SidebarServer[]
  currentServerId?: string
  canAddServer: boolean
  onSignOut: () => void
  signingOut?: boolean
}

const FILTER_FROM = 9

const LOGO = '/logo.svg'

export const Sidebar = ({
  community,
  servers,
  currentServerId,
  canAddServer,
  onSignOut,
  signingOut = false,
}: Props): JSX.Element => {
  const [filter, setFilter] = useState('')
  const needle = filter.trim().toLowerCase()
  const shown = needle
    ? servers.filter((server) => {
        return server.name.toLowerCase().includes(needle)
      })
    : servers
  const online = servers.reduce((sum, server) => {
    return sum + (server.online ?? 0)
  }, 0)
  const inCommunity = currentServerId === undefined
  const canInvite = useCan({ invitation: ['create'] })

  return (
    <div className="flex h-full flex-col">
      <div className="flex items-center gap-3 px-5 pt-5 pb-4">
        <img
          src={community?.logo ?? LOGO}
          alt=""
          className="size-[30px] shrink-0 rounded-[6px] object-cover"
          onError={(event) => {
            event.currentTarget.src = LOGO
          }}
        />
        <div className="min-w-0">
          <p className="truncate text-[15px] leading-tight font-semibold text-fg">
            {community?.name ?? m.common_brand()}
          </p>
          <p className="truncate text-[13px] leading-snug text-dim">
            {m.nav_community_summary({ servers: servers.length, online })}
          </p>
        </div>
      </div>

      <nav
        aria-label={m.layout_nav_label()}
        className="flex min-h-0 flex-1 flex-col"
      >
        <ul className="space-y-px px-3">
          {NAV.filter((item) => {
            return item.to !== '/members' || canInvite
          }).map((item) => {
            const Icon = item.icon
            return (
              <li key={item.to}>
                <Link
                  to={item.to}
                  activeOptions={{ exact: item.to === '/' }}
                  className={cn(
                    'group flex h-9 items-center gap-3 rounded-[7px] px-2.5 text-[14.5px] text-muted transition-colors duration-150 hover:bg-fg/4 hover:text-fg',
                    inCommunity &&
                      '[&.active]:bg-raised [&.active]:font-medium [&.active]:text-fg'
                  )}
                >
                  <Icon
                    size={18}
                    className={cn(
                      'shrink-0 text-dim transition-colors duration-150 group-hover:text-fg',
                      inCommunity && 'group-[.active]:text-accent'
                    )}
                  />
                  {item.label()}
                </Link>
              </li>
            )
          })}
        </ul>

        <div className="mx-3 mt-4 flex items-center justify-between border-t border-line px-2.5 pt-3 pb-1.5 text-[13px] text-dim">
          <span id="nav-servers">{m.nav_servers()}</span>
          <span className="tabular-nums">{servers.length}</span>
        </div>
        {servers.length >= FILTER_FROM && (
          <div className="px-3 pb-1.5">
            <input
              type="search"
              value={filter}
              aria-label={m.nav_servers_filter()}
              placeholder={m.nav_servers_filter()}
              onChange={(event) => {
                setFilter(event.target.value)
              }}
              className="h-8 w-full rounded-[7px] border border-line bg-ground px-2.5 text-sm text-fg placeholder:text-dim focus-visible:border-accent focus-visible:outline-none"
            />
          </div>
        )}
        <ul
          aria-labelledby="nav-servers"
          className="min-h-0 flex-1 space-y-px overflow-y-auto px-3 pb-3"
        >
          {shown.map((server) => {
            const current = server.id === currentServerId
            return (
              <li
                key={server.id}
                className={cn(current && 'rounded-[10px] bg-raised pb-1.5')}
              >
                <Link
                  to="/servers/$serverId"
                  params={{ serverId: server.id }}
                  className={cn(
                    'flex h-9 items-center gap-2.5 rounded-[7px] px-2.5 text-[14.5px] transition-colors duration-150',
                    current
                      ? 'font-medium text-fg'
                      : 'text-muted hover:bg-fg/4 hover:text-fg'
                  )}
                >
                  <StateDot
                    tone={server.tone}
                    label={server.stateLabel}
                    hideLabel
                  />
                  <span className="min-w-0 flex-1 truncate">{server.name}</span>
                  {server.online !== undefined && (
                    <span className="text-[13px] font-normal text-dim tabular-nums">
                      {server.online}
                    </span>
                  )}
                </Link>
                {current && (
                  <ul className="mr-1.5 ml-[17px] space-y-px border-l border-line-2 pl-2">
                    {SERVER_NAV.map((item) => {
                      return (
                        <li key={item.to}>
                          <Link
                            to={item.to}
                            params={{ serverId: server.id }}
                            activeOptions={{
                              exact: item.to === '/servers/$serverId',
                            }}
                            className="relative flex h-[30px] items-center rounded-md px-2.5 text-[14px] text-muted transition-colors duration-150 before:absolute before:inset-y-1 before:-left-[9px] before:w-px hover:bg-fg/4 hover:text-fg [&.active]:font-medium [&.active]:text-fg [&.active]:before:bg-accent"
                          >
                            {item.label()}
                          </Link>
                        </li>
                      )
                    })}
                  </ul>
                )}
              </li>
            )
          })}
          {needle && shown.length === 0 && (
            <li className="px-2.5 py-2 text-sm text-dim">
              {m.nav_servers_none()}
            </li>
          )}
          {canAddServer && (
            <li>
              <Link
                to="/servers/new"
                className="flex h-9 items-center gap-2.5 rounded-[7px] px-2.5 text-[14px] text-dim transition-colors duration-150 hover:bg-fg/4 hover:text-fg [&.active]:text-fg"
              >
                <IconPlus size={16} className="shrink-0" />
                {m.servers_add()}
              </Link>
            </li>
          )}
        </ul>
      </nav>

      <div className="flex items-center gap-1 border-t border-line px-3 py-2.5">
        <Link
          to="/account"
          className="flex h-8 min-w-0 flex-1 items-center gap-2.5 rounded-[7px] px-2.5 text-[14px] text-muted transition-colors duration-150 hover:bg-fg/4 hover:text-fg [&.active]:text-fg"
        >
          <IconUserCircle size={17} className="shrink-0 text-dim" />
          {m.common_account()}
        </Link>
        <span className="px-1 text-xs text-dim tabular-nums">
          v{__APP_VERSION__}
        </span>
        <button
          type="button"
          title={m.layout_signout()}
          aria-label={m.layout_signout()}
          disabled={signingOut}
          onClick={onSignOut}
          className="flex size-8 items-center justify-center rounded-[7px] text-dim transition-colors duration-150 hover:bg-fg/4 hover:text-fg disabled:opacity-50"
        >
          <IconLogout size={17} />
        </button>
      </div>
    </div>
  )
}
