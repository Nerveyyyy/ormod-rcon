import type { Server } from '@ormod/api/schemas/servers'
import { IconCheck, IconChevronDown, IconSearch } from '@tabler/icons-react'
import type { JSX } from 'react'
import { useEffect, useId, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { StateDot } from '@/components/ui/state-dot'
import { STATE_LABEL, STATE_TONE } from '@/features/servers/connection-state'
import { cn } from '@/lib/utils'
import { m } from '@/paraglide/messages.js'

// past this the list gets a search field
const SEARCH_FROM = 9
const WIDTH = 320

interface Props {
  servers: Server[]
  value: string | undefined
  onChange: (serverId: string | undefined) => void
}

// one server or all of them, from a list that can run to a hundred
export const ServerFilter = ({
  servers,
  value,
  onChange,
}: Props): JSX.Element => {
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const popover = useRef<HTMLDivElement>(null)
  const [open, setOpen] = useState(false)
  const [filter, setFilter] = useState('')
  const current = servers.find((server) => {
    return server.id === value
  })
  const searchable = servers.length >= SEARCH_FROM
  const needle = filter.trim().toLowerCase()
  const shown = needle
    ? servers.filter((server) => {
        return server.name.toLowerCase().includes(needle)
      })
    : servers

  useEffect(() => {
    const element = popover.current
    if (!element) return
    const onBeforeToggle = (event: Event): void => {
      if ((event as ToggleEvent).newState !== 'open' || !trigger.current) {
        return
      }
      const rect = trigger.current.getBoundingClientRect()
      const left = Math.min(rect.left, window.innerWidth - WIDTH - 8)
      element.style.left = `${Math.max(8, left)}px`
      element.style.top = `${rect.bottom + 6}px`
    }
    const onToggle = (event: Event): void => {
      const isOpen = (event as ToggleEvent).newState === 'open'
      setOpen(isOpen)
      if (isOpen) {
        element
          .querySelector<HTMLElement>('input, [aria-pressed="true"]')
          ?.focus()
      } else setFilter('')
    }
    element.addEventListener('beforetoggle', onBeforeToggle)
    element.addEventListener('toggle', onToggle)
    return () => {
      element.removeEventListener('beforetoggle', onBeforeToggle)
      element.removeEventListener('toggle', onToggle)
    }
  }, [])

  const pick = (serverId: string | undefined): void => {
    popover.current?.hidePopover()
    onChange(serverId)
  }

  const row = (
    key: string,
    selected: boolean,
    onSelect: () => void,
    content: JSX.Element
  ): JSX.Element => {
    return (
      <li key={key}>
        <button
          type="button"
          aria-pressed={selected}
          onClick={onSelect}
          className="flex h-[30px] w-full min-w-0 items-center gap-2.5 rounded-md px-2.5 text-left text-[14.5px] transition-colors duration-150 hover:bg-fg/5 focus-visible:bg-fg/5 focus-visible:outline-none"
        >
          {content}
          {selected && (
            <IconCheck
              size={16}
              aria-hidden="true"
              className="ml-auto shrink-0 text-accent"
            />
          )}
        </button>
      </li>
    )
  }

  return (
    <>
      <Button
        ref={trigger}
        popoverTarget={id}
        aria-expanded={open}
        aria-label={m.players_filter_server()}
        className={cn(
          'max-w-full',
          current && 'border-accent/50 hover:border-accent'
        )}
      >
        <span className="max-w-[200px] truncate">
          {current?.name ?? m.scope_all_servers()}
        </span>
        <IconChevronDown aria-hidden="true" className="text-dim" />
      </Button>
      <div
        ref={popover}
        id={id}
        popover="auto"
        className="pop-in fixed inset-auto m-0 w-[320px] max-w-[calc(100vw-16px)] rounded-xl border border-line bg-pop p-1.5 text-fg shadow-[var(--float-shadow)]"
      >
        {searchable && (
          <div className="relative mb-1.5">
            <IconSearch
              size={16}
              aria-hidden="true"
              className="pointer-events-none absolute top-1/2 left-2.5 -translate-y-1/2 text-dim"
            />
            <input
              type="search"
              value={filter}
              aria-label={m.players_filter_server_search()}
              placeholder={m.players_filter_server_search()}
              onChange={(event) => {
                setFilter(event.target.value)
              }}
              onKeyDown={(event) => {
                const only = shown[0]
                if (event.key === 'Enter' && shown.length === 1 && only) {
                  pick(only.id)
                }
              }}
              className="h-9 w-full rounded-lg border border-line bg-ground pr-2.5 pl-8 text-sm text-fg placeholder:text-dim focus-visible:border-accent focus-visible:outline-none"
            />
          </div>
        )}
        <ul
          aria-label={m.players_filter_server()}
          className="max-h-[min(360px,60dvh)] overflow-y-auto"
        >
          {!needle &&
            row(
              'all',
              value === undefined,
              () => {
                pick(undefined)
              },
              <span className="text-fg">{m.scope_all_servers()}</span>
            )}
          {shown.map((server) => {
            const state = server.status.state
            return row(
              server.id,
              server.id === value,
              () => {
                pick(server.id)
              },
              <>
                <StateDot
                  tone={STATE_TONE[state]}
                  label={STATE_LABEL[state]()}
                  hideLabel
                />
                <span
                  className={cn(
                    'min-w-0 truncate',
                    state === 'online' ? 'text-fg' : 'text-muted'
                  )}
                >
                  {server.name}
                </span>
              </>
            )
          })}
          {shown.length === 0 && (
            <li className="px-2.5 py-1.5 text-sm text-muted">
              {m.ui_filter_no_match()}
            </li>
          )}
        </ul>
      </div>
    </>
  )
}
