import type { ComponentType, JSX, ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { m } from '@/paraglide/messages.js'
import {
  IconLayoutDashboard,
  IconServer,
  IconUserCircle,
} from '@tabler/icons-react'
import { Button } from '@/components/ui/button'
import { Brand } from '@/components/layout/brand'

interface NavItem {
  to: string
  label: () => string
  icon: ComponentType<{ size?: number }>
}

const NAV: NavItem[] = [
  {
    to: '/',
    label: m.common_home,
    icon: IconLayoutDashboard,
  },
  {
    to: '/servers',
    label: m.servers_title,
    icon: IconServer,
  },
  {
    to: '/account',
    label: m.common_account,
    icon: IconUserCircle,
  },
]

interface DashboardShellProps {
  onSignOut: () => void
  signingOut?: boolean
  children: ReactNode
}

export const DashboardShell = ({
  onSignOut,
  signingOut = false,
  children,
}: DashboardShellProps): JSX.Element => {
  return (
    <div className="flex h-screen">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-card focus:px-3 focus:py-2 focus:text-sm focus:text-foreground"
      >
        {m.layout_skip()}
      </a>
      <aside className="flex w-56 flex-col border-r border-border bg-card">
        <div className="flex h-14 items-center border-b border-border px-5 font-mono text-base font-bold tracking-wide text-foreground">
          <Brand separatorClassName="text-primary" />
        </div>
        <nav
          aria-label={m.layout_nav_label()}
          className="flex flex-1 flex-col gap-1 p-3"
        >
          {NAV.map((item) => {
            const Icon = item.icon
            return (
              <Link
                key={item.to}
                to={item.to}
                activeOptions={{ exact: item.to === '/' }}
                className="flex items-center gap-3 rounded-md px-3 py-2 text-sm text-muted-foreground transition-colors hover:bg-accent hover:text-foreground [&.active]:bg-accent [&.active]:text-foreground"
              >
                <Icon size={16} />
                {item.label()}
              </Link>
            )
          })}
        </nav>
        <div className="space-y-1 border-t border-border p-3">
          <Button
            variant="ghost"
            size="sm"
            className="w-full justify-start text-muted-foreground"
            disabled={signingOut}
            onClick={onSignOut}
          >
            {m.layout_signout()}
          </Button>
          <p className="px-3 text-xs tabular-nums text-muted-foreground/70">
            v{__APP_VERSION__}
          </p>
        </div>
      </aside>
      <main id="main" tabIndex={-1} className="flex-1 overflow-auto p-8">
        {children}
      </main>
    </div>
  )
}
