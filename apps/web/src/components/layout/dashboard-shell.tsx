import { IconMenu2 } from '@tabler/icons-react'
import type { JSX, ReactNode } from 'react'
import { useEffect, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'
import { m } from '@/paraglide/messages.js'

interface Props {
  sidebar: ReactNode
  // the scope and page, named in the top bar below the sidebar breakpoint
  scope: ReactNode
  children: ReactNode
}

export const DashboardShell = ({
  sidebar,
  scope,
  children,
}: Props): JSX.Element => {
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
    <div className="flex h-dvh flex-col nav:flex-row">
      <a
        href="#main"
        className="sr-only focus:not-sr-only focus:fixed focus:top-2 focus:left-2 focus:z-50 focus:rounded-md focus:bg-side focus:px-3 focus:py-2 focus:text-sm focus:text-fg"
      >
        {m.layout_skip()}
      </a>
      <header className="flex h-[52px] shrink-0 items-center gap-2 border-b border-line bg-side px-2 nav:hidden">
        <Button
          ref={menuButton}
          variant="plain"
          size="icon"
          className="size-9"
          aria-label={m.layout_menu_open()}
          aria-expanded={open}
          aria-controls="app-drawer"
          onClick={() => {
            setOpen(true)
          }}
        >
          <IconMenu2 aria-hidden="true" />
        </Button>
        <div className="flex min-w-0 items-center gap-2 text-[14.5px]">
          {scope}
        </div>
      </header>
      {open && (
        <div
          aria-hidden="true"
          className="fixed inset-0 z-30 bg-shade/70 nav:hidden"
          onClick={close}
        />
      )}
      {/* biome-ignore lint/a11y/useKeyWithClickEvents: closes the drawer once a link inside was followed, the links bring their own keys */}
      <aside
        id="app-drawer"
        ref={drawer}
        onClick={(event) => {
          if ((event.target as HTMLElement).closest('a')) setOpen(false)
        }}
        className={cn(
          'fixed inset-y-0 left-0 z-40 w-[min(300px,86vw)] border-r border-line bg-side transition-[translate] duration-300 ease-out motion-reduce:transition-none nav:static nav:w-[264px] nav:shrink-0 nav:translate-x-0',
          !open && '-translate-x-full max-nav:invisible'
        )}
      >
        {sidebar}
      </aside>
      <main
        id="main"
        tabIndex={-1}
        // a page marked data-fill takes the height that is left, banner or not
        className="min-w-0 flex-1 overflow-x-hidden overflow-y-auto focus:outline-none has-[>[data-fill]]:flex has-[>[data-fill]]:flex-col"
      >
        {children}
      </main>
    </div>
  )
}
