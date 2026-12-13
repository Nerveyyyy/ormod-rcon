import { IconDotsVertical } from '@tabler/icons-react'
import type { ComponentType, JSX, KeyboardEvent, ReactNode } from 'react'
import { Fragment, useEffect, useId, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { cn } from '@/lib/utils'

export interface MenuItem {
  label: string
  icon?: ComponentType<{ size?: number; className?: string }>
  onSelect: () => void
  // red, after a separator
  danger?: boolean
}

interface Props {
  label: string
  items: MenuItem[]
  title?: string
  // the trigger's content, a kebab when left out
  children?: ReactNode
  className?: string
}

const WIDTH = 248
const ITEM_HEIGHT = 36

export const Menu = ({
  label,
  items,
  title,
  children,
  className,
}: Props): JSX.Element => {
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const menu = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)

  useEffect(() => {
    const popover = menu.current
    if (!popover) return
    // a popover sits in the top layer, so it is placed against the viewport
    const onBeforeToggle = (event: Event): void => {
      if ((event as ToggleEvent).newState !== 'open' || !trigger.current) {
        return
      }
      const rect = trigger.current.getBoundingClientRect()
      const height = items.length * ITEM_HEIGHT + (title ? 40 : 12)
      const left = Math.min(rect.right - WIDTH, window.innerWidth - WIDTH - 8)
      const below = rect.bottom + 6
      const top =
        below + height > window.innerHeight - 8
          ? Math.max(8, rect.top - 6 - height)
          : below
      popover.style.left = `${Math.max(8, left)}px`
      popover.style.top = `${top}px`
    }
    const onToggle = (event: Event): void => {
      const isOpen = (event as ToggleEvent).newState === 'open'
      setOpen(isOpen)
      if (isOpen) {
        popover.querySelector<HTMLElement>('[role="menuitem"]')?.focus()
      }
    }
    popover.addEventListener('beforetoggle', onBeforeToggle)
    popover.addEventListener('toggle', onToggle)
    return () => {
      popover.removeEventListener('beforetoggle', onBeforeToggle)
      popover.removeEventListener('toggle', onToggle)
    }
  }, [items.length, title])

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const all = [
      ...event.currentTarget.querySelectorAll<HTMLElement>('[role="menuitem"]'),
    ]
    const at = all.indexOf(document.activeElement as HTMLElement)
    const next = {
      ArrowDown: (at + 1) % all.length,
      ArrowUp: (at - 1 + all.length) % all.length,
      Home: 0,
      End: all.length - 1,
    }[event.key]
    if (next === undefined) return
    event.preventDefault()
    all[next]?.focus()
  }

  const firstDanger = items.findIndex((item) => {
    return item.danger
  })

  return (
    <>
      <Button
        ref={trigger}
        variant={children ? 'ghost' : 'plain'}
        size={children ? 'default' : 'icon'}
        popoverTarget={id}
        aria-haspopup="menu"
        aria-expanded={open}
        aria-label={children ? undefined : label}
        className={className}
      >
        {children ?? <IconDotsVertical aria-hidden="true" />}
      </Button>
      <div
        ref={menu}
        id={id}
        popover="auto"
        role="menu"
        aria-label={label}
        onKeyDown={onKeyDown}
        className="pop-in fixed inset-auto m-0 w-[248px] text-left rounded-[10px] border border-line bg-pop p-1.5 text-fg shadow-[var(--float-shadow)]"
      >
        {title && (
          <p className="px-2.5 pt-1 pb-2 text-[13px] text-dim">{title}</p>
        )}
        {items.map((item, index) => {
          const Icon = item.icon
          return (
            <Fragment key={item.label}>
              {index === firstDanger && index > 0 && (
                <hr className="mx-1 my-1.5 border-line" />
              )}
              <button
                type="button"
                role="menuitem"
                tabIndex={-1}
                onClick={() => {
                  menu.current?.hidePopover()
                  item.onSelect()
                }}
                className={cn(
                  'flex h-9 w-full items-center gap-2.5 rounded-md px-2.5 text-left text-[14.5px] transition-colors duration-150 focus-visible:outline-none',
                  item.danger
                    ? 'text-bad hover:bg-bad/12 focus-visible:bg-bad/12'
                    : 'hover:bg-fg/5 focus-visible:bg-fg/5'
                )}
              >
                {Icon && (
                  <Icon
                    size={17}
                    className={item.danger ? 'text-bad' : 'text-muted'}
                  />
                )}
                {item.label}
              </button>
            </Fragment>
          )
        })}
      </div>
    </>
  )
}
