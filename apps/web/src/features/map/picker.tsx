import { IconSelector } from '@tabler/icons-react'
import type { JSX } from 'react'
import { useId, useRef, useState } from 'react'
import { cn } from '@/lib/utils'
import { m } from '@/paraglide/messages.js'

const TRIGGER =
  'w-full appearance-none rounded-lg border border-line-2 bg-raised pr-9 pl-3 font-medium text-fg transition-[border-color,box-shadow] duration-150 focus-visible:border-accent focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent)_20%,transparent)] focus-visible:outline-none'
const ROW =
  'flex cursor-pointer items-center gap-2.5 rounded-[7px] px-2.5 py-[7px] text-[14.5px] hover:bg-fg/4'
const MENU_WIDTH = 240

const Chevrons = (): JSX.Element => {
  return (
    <IconSelector
      size={16}
      aria-hidden="true"
      className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-dim"
    />
  )
}

interface Props<T extends string> {
  label: string
  value: T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
  className?: string
}

export const Picker = <T extends string>({
  label,
  value,
  options,
  onChange,
  className,
}: Props<T>): JSX.Element => {
  return (
    <div className="relative">
      <select
        aria-label={label}
        value={value}
        onChange={(event) => {
          onChange(event.target.value as T)
        }}
        className={cn(TRIGGER, className)}
      >
        {options.map((option) => {
          return (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          )
        })}
      </select>
      <Chevrons />
    </div>
  )
}

interface ServerSelectProps {
  servers: { id: string; name: string }[]
  // all of them when left out
  value: string[] | undefined
  onChange: (value: string[] | undefined) => void
}

// ticks apply when the list closes, so several make one query
export const ServerSelect = ({
  servers,
  value,
  onChange,
}: ServerSelectProps): JSX.Element => {
  const id = useId()
  const trigger = useRef<HTMLButtonElement>(null)
  const [open, setOpen] = useState(false)
  const all = servers.map((server) => {
    return server.id
  })
  const [ticked, setTicked] = useState(value ?? all)

  let text: string = m.map_server_all()
  if (value?.length === 1) {
    text =
      servers.find((server) => {
        return server.id === value[0]
      })?.name ?? text
  } else if (value) {
    text = m.map_server_count({ count: value.length, total: servers.length })
  }

  return (
    <div className="relative">
      <button
        ref={trigger}
        type="button"
        popoverTarget={id}
        aria-expanded={open}
        title={m.map_server()}
        className={cn(
          TRIGGER,
          'h-[38px] min-w-[140px] max-w-[240px] truncate text-left text-[14.5px] nav:min-w-[176px]'
        )}
      >
        {text}
      </button>
      <Chevrons />
      <fieldset
        id={id}
        popover="auto"
        aria-label={m.map_server()}
        // a popover sits in the top layer, so it is placed against the viewport
        onBeforeToggle={(event) => {
          const box = trigger.current?.getBoundingClientRect()
          if (event.newState !== 'open' || !box) return
          setTicked(value ?? all)
          const { style } = event.currentTarget
          const left = Math.min(
            box.right - MENU_WIDTH,
            window.innerWidth - MENU_WIDTH - 8
          )
          style.top = `${box.bottom + 6}px`
          style.left = `${Math.max(8, left)}px`
          style.maxHeight = `${Math.min(420, window.innerHeight - box.bottom - 14)}px`
        }}
        onToggle={(event) => {
          setOpen(event.newState === 'open')
          if (event.newState === 'open' || ticked.length === 0) return
          onChange(ticked.length === all.length ? undefined : ticked)
        }}
        style={{ width: MENU_WIDTH }}
        className="pop-in fixed inset-auto m-0 min-w-0 origin-top overflow-y-auto rounded-[10px] border border-line-2 bg-pop p-1.5 text-fg shadow-[var(--float-shadow)]"
      >
        <label className={cn(ROW, 'border-b border-line')}>
          <input
            type="checkbox"
            checked={ticked.length === all.length}
            onChange={(event) => {
              setTicked(event.target.checked ? all : [])
            }}
            className="size-4 shrink-0"
          />
          {m.map_server_all()}
        </label>
        {servers.map((server) => {
          return (
            <label key={server.id} className={ROW}>
              <input
                type="checkbox"
                checked={ticked.includes(server.id)}
                onChange={(event) => {
                  setTicked(
                    event.target.checked
                      ? [...ticked, server.id]
                      : ticked.filter((other) => {
                          return other !== server.id
                        })
                  )
                }}
                className="size-4 shrink-0"
              />
              <span className="truncate">{server.name}</span>
            </label>
          )
        })}
      </fieldset>
    </div>
  )
}
