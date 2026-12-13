import type { JSX, ReactNode } from 'react'
import { useCallback, useEffect, useRef } from 'react'
import { m } from '@/paraglide/messages.js'
import { useHeldCount, useMergeHeld } from './live'
import type { LogFilters, LogTab } from './queries'

interface Props {
  serverId: string
  tab: LogTab
  filters: LogFilters
  children: ReactNode
}

// New rows wait behind a quiet bar so the list never moves under the reader.
// At the top with the pointer off the list they merge on their own.
export const NewRows = ({
  serverId,
  tab,
  filters,
  children,
}: Props): JSX.Element => {
  const count = useHeldCount(serverId, tab, filters)
  const merge = useMergeHeld(serverId, tab, filters)
  const box = useRef<HTMLDivElement>(null)
  const mergeRef = useRef(merge)
  mergeRef.current = merge

  const settle = useCallback((): void => {
    const element = box.current
    if (!element || element.matches(':hover')) return
    const scroller = element.closest('main')
    if ((scroller?.scrollTop ?? window.scrollY) <= 8) mergeRef.current()
  }, [])

  useEffect(() => {
    const element = box.current
    element?.addEventListener('mouseleave', settle)
    return () => {
      element?.removeEventListener('mouseleave', settle)
    }
  }, [settle])

  useEffect(() => {
    if (count === 0) return
    settle()
    const scroller = box.current?.closest('main')
    scroller?.addEventListener('scroll', settle, { passive: true })
    return () => {
      scroller?.removeEventListener('scroll', settle)
    }
  }, [count, settle])

  return (
    <div ref={box}>
      {count > 0 && (
        <button
          type="button"
          onClick={merge}
          className="mb-2 w-full rounded-lg border border-line bg-side py-1.5 text-center text-[13.5px] text-muted transition-colors duration-150 hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
        >
          {m.logs_new_rows({ count })}
        </button>
      )}
      {children}
    </div>
  )
}
