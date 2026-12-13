import type { JSX, KeyboardEvent } from 'react'
import { useEffect, useRef, useState } from 'react'
import { cn } from '@/lib/utils'

interface Tab<T extends string> {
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
  const listRef = useRef<HTMLDivElement>(null)
  const [fade, setFade] = useState({ start: false, end: false })

  const measure = (): void => {
    const list = listRef.current
    if (!list) return
    const start = list.scrollLeft > 1
    const end = list.scrollLeft + list.clientWidth < list.scrollWidth - 1
    setFade((current) => {
      return current.start === start && current.end === end
        ? current
        : { start, end }
    })
  }

  const widthKey = tabs
    .map((tab) => {
      return `${tab.label}${tab.count ?? ''}`
    })
    .join()

  // biome-ignore lint/correctness/useExhaustiveDependencies: measure reads the ref only, the selected tab and anything that changes tab widths are the triggers
  useEffect(() => {
    document
      .getElementById(tabId(value))
      ?.scrollIntoView({ inline: 'nearest', block: 'nearest' })
    measure()
  }, [value, widthKey])

  // biome-ignore lint/correctness/useExhaustiveDependencies: measure reads the ref only
  useEffect(() => {
    const list = listRef.current
    if (!list) return
    const observer = new ResizeObserver(measure)
    observer.observe(list)
    return () => {
      observer.disconnect()
    }
  }, [])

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
      ref={listRef}
      role="tablist"
      aria-label={label}
      onKeyDown={onKeyDown}
      onScroll={measure}
      style={{
        maskImage: `linear-gradient(to right, ${fade.start ? 'transparent' : '#000'}, #000 2rem, #000 calc(100% - 2rem), ${fade.end ? 'transparent' : '#000'})`,
      }}
      className={cn(
        'flex gap-6 overflow-x-auto border-b border-line [scrollbar-width:none]',
        className
      )}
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
              '-mb-px flex h-10 shrink-0 items-center whitespace-nowrap gap-1.5 border-b-2 text-[14.5px] font-medium transition-colors duration-150',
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
