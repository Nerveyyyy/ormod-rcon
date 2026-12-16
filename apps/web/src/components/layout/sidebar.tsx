import {
  IconAdjustmentsHorizontal,
  IconBan,
  IconChevronRight,
  IconHistory,
  IconHome,
  IconLayoutDashboard,
  IconListDetails,
  IconLogout,
  IconMap2,
  IconPlus,
  IconRepeat,
  IconSettings,
  IconUserCircle,
  IconUserShield,
  IconUsers,
  IconUsersGroup,
} from '@tabler/icons-react'
import { Link } from '@tanstack/react-router'
import type { ComponentType, JSX } from 'react'
import { useEffect, useRef, useState } from 'react'
import type { Tone } from '@/components/ui/state-dot'
import { StateDot } from '@/components/ui/state-dot'
import { useAccess, useCan, useRoleCan } from '@/features/auth/permissions'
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
    to: '/map',
    label: m.nav_map,
    icon: IconMap2,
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
] as const satisfies NavItem[]

export interface SidebarServer {
  id: string
  name: string
  tone: Tone
  stateLabel: string
  disabled?: boolean
  // online players, left out while the server is not connected
  online?: number
}

export type SidebarMode = 'single' | 'list' | 'dense'

export const DENSE_FROM = 8

// one server is the community's only place, many need a filter and a pinned
// block for the open server's pages
export const sidebarMode = (count: number): SidebarMode => {
  if (count === 1) return 'single'
  return count >= DENSE_FROM ? 'dense' : 'list'
}

interface Props {
  community?: { name: string; logo: string | null }
  servers: SidebarServer[]
  currentServerId?: string
  canAddServer: boolean
  onSignOut: () => void
  signingOut?: boolean
}

const LOGO = '/logo.svg'

const ITEM =
  'group flex h-9 items-center gap-3 rounded-[7px] px-2.5 text-[14.5px] text-muted transition-colors duration-150 hover:bg-fg/4 hover:text-fg'
const ITEM_ACTIVE =
  '[&.active]:bg-raised [&.active]:font-medium [&.active]:text-fg'
const ICON =
  'shrink-0 text-dim transition-colors duration-150 group-hover:text-fg'
const GROUP =
  'mx-3 mt-4 flex items-center gap-2 border-t border-line px-2.5 pt-3 pb-1.5 text-[13px] text-dim'

interface ServerPagesProps {
  server: SidebarServer
  // 30px rows, so a long list keeps room on a laptop screen
  compact?: boolean
  className?: string
}

// the open server's pages as a group of their own, titled with its name
const ServerPages = ({
  server,
  compact = false,
  className,
}: ServerPagesProps): JSX.Element => {
  const id = `nav-server-${server.id}`
  return (
    <div className={className}>
      <p className={GROUP}>
        <StateDot tone={server.tone} label={server.stateLabel} hideLabel />
        <span id={id} className="min-w-0 truncate font-medium text-muted">
          {server.name}
        </span>
      </p>
      <ul
        aria-labelledby={id}
        className={cn(
          'space-y-px px-3',
          compact && 'short:flex short:space-y-0 short:gap-px'
        )}
      >
        {SERVER_NAV.map((item) => {
          const Icon = item.icon
          return (
            <li key={item.to} className={cn(compact && 'short:flex-1')}>
              <Link
                to={item.to}
                params={{ serverId: server.id }}
                title={compact ? item.label() : undefined}
                activeOptions={{ exact: item.to === '/servers/$serverId' }}
                className={cn(
                  ITEM,
                  ITEM_ACTIVE,
                  compact &&
                    'h-[30px] text-[14px] short:justify-center short:px-0'
                )}
              >
                <Icon
                  size={compact ? 17 : 18}
                  className={cn(ICON, 'group-[.active]:text-accent')}
                />
                <span className={cn(compact && 'short:sr-only')}>
                  {item.label()}
                </span>
              </Link>
            </li>
          )
        })}
      </ul>
    </div>
  )
}

const AddServer = ({ className }: { className?: string }): JSX.Element => {
  return (
    <Link
      to="/servers/new"
      className={cn(
        'flex h-9 items-center gap-2.5 rounded-[7px] px-2.5 text-[14px] text-dim transition-colors duration-150 hover:bg-fg/4 hover:text-fg [&.active]:text-fg',
        className
      )}
    >
      <IconPlus size={16} className="shrink-0" />
      {m.servers_add()}
    </Link>
  )
}

export const Sidebar = ({
  community,
  servers,
  currentServerId,
  canAddServer,
  onSignOut,
  signingOut = false,
}: Props): JSX.Element => {
  const [filter, setFilter] = useState('')
  const list = useRef<HTMLUListElement>(null)
  const mode = sidebarMode(servers.length)
  const dense = mode === 'dense'
  const needle = dense ? filter.trim().toLowerCase() : ''
  const shown = needle
    ? servers.filter((server) => {
        return server.name.toLowerCase().includes(needle)
      })
    : servers
  const current = servers.find((server) => {
    return server.id === currentServerId
  })
  const active = shown.filter((server) => {
    return !server.disabled
  })
  const folded = shown.filter((server) => {
    return server.disabled
  })
  const [expanded, setExpanded] = useState(false)
  const foldOpen =
    expanded ||
    needle !== '' ||
    folded.some((server) => {
      return server.id === currentServerId
    })
  const online = servers.reduce((sum, server) => {
    return sum + (server.online ?? 0)
  }, 0)
  const inCommunity = currentServerId === undefined
  const canSeeMembers = useRoleCan({ invitation: ['create'] })
  const canSchedule = useCan({ schedule: ['read'] })
  const canReadServers = useAccess().canAny({ server: ['read'] })

  // a long list keeps the open server in view, scrolling only itself
  useEffect(() => {
    if (!dense || !currentServerId) return
    const box = list.current
    const row = box?.querySelector<HTMLElement>('[data-current]')
    if (!box || !row) return
    const top = row.offsetTop - box.scrollTop
    if (top < 0 || top + row.offsetHeight > box.clientHeight) {
      box.scrollTop = row.offsetTop - (box.clientHeight - row.offsetHeight) / 2
    }
  }, [dense, currentServerId])

  const renderServer = (server: SidebarServer): JSX.Element => {
    const open = server.id === currentServerId
    return (
      <li
        key={server.id}
        data-current={open || undefined}
        className={cn(open && !dense && 'rounded-[10px] bg-raised pb-1.5')}
      >
        <Link
          to="/servers/$serverId"
          params={{ serverId: server.id }}
          className={cn(
            'flex items-center gap-2.5 rounded-[7px] px-2.5 transition-colors duration-150',
            dense ? 'h-[30px] text-[14px]' : 'h-9 text-[14.5px]',
            open
              ? 'font-medium text-fg'
              : 'text-muted hover:bg-fg/4 hover:text-fg',
            open && dense && 'bg-raised'
          )}
        >
          <StateDot tone={server.tone} label={server.stateLabel} hideLabel />
          <span className="min-w-0 flex-1 truncate">{server.name}</span>
          {server.online !== undefined && (
            <span className="text-[13px] font-normal text-dim tabular-nums">
              {server.online}
            </span>
          )}
        </Link>
        {open && !dense && (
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
  }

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
        className="flex min-h-0 flex-1 flex-col overflow-y-auto"
      >
        <ul className="shrink-0 space-y-px px-3">
          {NAV.filter((item) => {
            if (item.to === '/members') return canSeeMembers
            if (item.to === '/automation') return canSchedule
            if (['/players', '/map', '/bans', '/audit'].includes(item.to)) {
              return canReadServers
            }
            return true
          }).map((item) => {
            const Icon = item.icon
            return (
              <li key={item.to}>
                <Link
                  to={item.to}
                  activeOptions={{ exact: item.to === '/' }}
                  className={cn(
                    ITEM,
                    inCommunity && ITEM_ACTIVE,
                    dense && 'short:h-8'
                  )}
                >
                  <Icon
                    size={18}
                    className={cn(
                      ICON,
                      inCommunity && 'group-[.active]:text-accent'
                    )}
                  />
                  {item.label()}
                </Link>
              </li>
            )
          })}
        </ul>

        {mode === 'single' && servers[0] && (
          <>
            <ServerPages server={servers[0]} />
            {canAddServer && <AddServer className="mx-3 mt-1 mb-3" />}
          </>
        )}

        {mode !== 'single' && (
          <>
            <div className={cn(GROUP, 'shrink-0 justify-between')}>
              <span id="nav-servers">{m.nav_servers()}</span>
              <span className="flex items-center gap-1">
                <span className="tabular-nums">{servers.length}</span>
                {dense && canAddServer && (
                  <Link
                    to="/servers/new"
                    title={m.servers_add()}
                    aria-label={m.servers_add()}
                    className="-my-1 -mr-1.5 flex size-6 items-center justify-center rounded-md text-dim transition-colors duration-150 hover:bg-fg/4 hover:text-fg"
                  >
                    <IconPlus size={15} />
                  </Link>
                )}
              </span>
            </div>
            {dense && (
              <div className="shrink-0 px-3 pb-1.5">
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
              ref={list}
              aria-labelledby="nav-servers"
              className={cn(
                'relative space-y-px overflow-y-auto px-3 pb-3',
                dense
                  ? 'min-h-20 flex-1 mask-b-from-[calc(100%-1rem)]'
                  : 'min-h-0 flex-1'
              )}
            >
              {active.map(renderServer)}
              {folded.length > 0 && (
                <li>
                  <button
                    type="button"
                    aria-expanded={foldOpen}
                    aria-controls="nav-servers-disabled"
                    onClick={() => {
                      setExpanded(!expanded)
                    }}
                    className="flex h-[30px] w-full items-center gap-2 rounded-[7px] px-2.5 text-[13px] text-dim transition-colors duration-150 hover:bg-fg/4 hover:text-fg"
                  >
                    <IconChevronRight
                      size={14}
                      aria-hidden="true"
                      className={cn(
                        'shrink-0 transition-transform duration-150',
                        foldOpen && 'rotate-90'
                      )}
                    />
                    {m.nav_servers_disabled()}
                    <span className="ml-auto tabular-nums">
                      {folded.length}
                    </span>
                  </button>
                  {foldOpen && (
                    <ul id="nav-servers-disabled" className="space-y-px">
                      {folded.map(renderServer)}
                    </ul>
                  )}
                </li>
              )}
              {needle && shown.length === 0 && (
                <li className="px-2.5 py-2 text-sm text-dim">
                  {m.nav_servers_none()}
                </li>
              )}
              {!dense && canAddServer && (
                <li>
                  <AddServer />
                </li>
              )}
            </ul>
            {dense && current && (
              <ServerPages server={current} compact className="shrink-0 pb-3" />
            )}
          </>
        )}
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
