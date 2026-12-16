import {
  IconBan,
  IconChevronRight,
  IconHistory,
  IconHome,
  IconLogout,
  IconMap2,
  IconPlus,
  IconRepeat,
  IconSettings,
  IconUserCircle,
  IconUsers,
  IconUsersGroup,
} from '@tabler/icons-react'
import { Link } from '@tanstack/react-router'
import type { ComponentType, JSX } from 'react'
import { useEffect, useRef, useState } from 'react'
import type { Tone } from '@/components/ui/state-dot'
import { StateDot } from '@/components/ui/state-dot'
import { useAccess, useCan, useRoleCan } from '@/features/auth/permissions'
import type { ServerPage } from '@/features/servers/server-bar'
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

export interface SidebarServer {
  id: string
  name: string
  tone: Tone
  stateLabel: string
  disabled?: boolean
  // online players, left out while the server is not connected
  online?: number
}

// a list this long gets a filter and tighter rows
export const DENSE_FROM = 8

interface Props {
  community?: { name: string; logo: string | null }
  servers: SidebarServer[]
  currentServerId?: string
  // the page a server link opens, so switching server keeps the page
  serverPage?: ServerPage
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

const AddServer = (): JSX.Element => {
  return (
    <Link
      to="/servers/new"
      className="flex h-9 items-center gap-2.5 rounded-[7px] px-2.5 text-[14px] text-dim transition-colors duration-150 hover:bg-fg/4 hover:text-fg [&.active]:text-fg"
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
  serverPage = '/servers/$serverId',
  canAddServer,
  onSignOut,
  signingOut = false,
}: Props): JSX.Element => {
  const [filter, setFilter] = useState('')
  const list = useRef<HTMLUListElement>(null)
  const dense = servers.length >= DENSE_FROM
  const needle = dense ? filter.trim().toLowerCase() : ''
  const shown = needle
    ? servers.filter((server) => {
        return server.name.toLowerCase().includes(needle)
      })
    : servers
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
      <li key={server.id} data-current={open || undefined}>
        <Link
          to={serverPage}
          params={{ serverId: server.id }}
          className={cn(
            'flex items-center gap-2.5 rounded-[7px] px-2.5 transition-colors duration-150',
            dense ? 'h-[30px] text-[14px]' : 'h-9 text-[14.5px]',
            open
              ? 'bg-raised font-medium text-fg'
              : 'text-muted hover:bg-fg/4 hover:text-fg'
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
                <span className="ml-auto tabular-nums">{folded.length}</span>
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
