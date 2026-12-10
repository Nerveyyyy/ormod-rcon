import { useEffect, useRef, useState } from 'react'
import type { ComponentType, JSX, ReactNode } from 'react'
import { Link } from '@tanstack/react-router'
import { m } from '@/paraglide/messages.js'
import {
  IconLayoutDashboard,
  IconMenu2,
  IconServer,
  IconUserCircle,
} from '@tabler/icons-react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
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
  const [open, setOpen] = useState(false)
  const menuButton = useRef<HTMLButtonElement>(null)
  const drawer = useRef<HTMLElement>(null)

  const close = (): void => {
    setOpen(false)
    menuButton.current?.focus()
  }

  useEffect(() => {
    if (!open) return
    drawer.current?.querySelector('a')?.focus()
    const onKeyDown = (event: KeyboardEvent): void => {
      if (event.key === 'Escape') {
        setOpen(false)
        menuButton.current?.focus()
      }
    }
    document.addEventListener('keydown', onKeyDown)
    return () => {
      document.removeEventListener('keydown', onKeyDown)
    }
  }, [open])

  return (
    <div className="flex h-screen flex-col md:flex-row">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-card focus:px-3 focus:py-2 focus:text-sm focus:text-foreground"
      >
        {m.layout_skip()}
      </a>
      <header className="flex h-14 shrink-0 items-center gap-2 border-b border-border bg-card px-3 md:hidden">
        <Button
          ref={menuButton}
          variant="ghost"
          size="icon"
          aria-label={m.layout_menu_open()}
          aria-expanded={open}
          aria-controls="app-drawer"
          onClick={() => {
            setOpen(true)
          }}
        >
          <IconMenu2 aria-hidden="true" />
        </Button>
        <Brand
          className="font-mono text-base font-bold tracking-wide text-foreground"
          separatorClassName="text-primary"
        />
      </header>
      {open && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-30 bg-black/60 md:hidden"
          onClick={close}
        />
      )}
      <aside
        id="app-drawer"
        ref={drawer}
        className={cn(
          'fixed inset-y-0 left-0 z-40 flex w-56 flex-col border-r border-border bg-card transition-[translate] duration-200 ease-out motion-reduce:transition-none md:static md:translate-x-0',
          !open && '-translate-x-full max-md:invisible'
        )}
      >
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
                onClick={close}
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
      <main
        id="main"
        tabIndex={-1}
        className="min-w-0 flex-1 overflow-auto p-4 md:p-8"
      >
        {children}
      </main>
    </div>
  )
}
