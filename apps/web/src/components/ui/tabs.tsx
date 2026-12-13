import type { JSX, KeyboardEvent } from 'react'
import { cn } from '@/lib/utils'

export interface Tab<T extends string> {
  id: T
  label: string
  count?: number
}

interface Props<T extends string> {
  label: string
  tabs: Tab<T>[]
  value: T
  // the route puts the tab in a search param
  onChange: (id: T) => void
  className?: string
}

export const tabId = (id: string): string => {
  return `tab-${id}`
}

export const Tabs = <T extends string>({
  label,
  tabs,
  value,
  onChange,
  className,
}: Props<T>): JSX.Element => {
  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const at = tabs.findIndex((tab) => {
      return tab.id === value
    })
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key]
    if (step === undefined) return
    const next = tabs[(at + step + tabs.length) % tabs.length]
    if (!next) return
    event.preventDefault()
    onChange(next.id)
    document.getElementById(tabId(next.id))?.focus()
  }

  return (
    <div
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
      className={cn('flex gap-6 border-b border-line', className)}
    >
      {tabs.map((tab) => {
        const selected = tab.id === value
        return (
          <button
            key={tab.id}
            id={tabId(tab.id)}
            type="button"
            role="tab"
            aria-selected={selected}
            tabIndex={selected ? 0 : -1}
            onClick={() => {
              onChange(tab.id)
            }}
            className={cn(
              '-mb-px flex h-10 items-center gap-1.5 border-b-2 text-[14.5px] font-medium transition-colors duration-150',
              selected
                ? 'border-accent text-fg'
                : 'border-transparent text-muted hover:text-fg'
            )}
          >
            {tab.label}
            {tab.count !== undefined && (
              <span className="font-normal text-dim">{tab.count}</span>
            )}
          </button>
        )
      })}
    </div>
  )
}
