import { IconChevronLeft, IconChevronRight } from '@tabler/icons-react'
import type { JSX, KeyboardEvent } from 'react'
import { useEffect, useRef } from 'react'
import { Button } from '@/components/ui/button'
import { dateTime } from '@/lib/time'
import { cn } from '@/lib/utils'
import { m } from '@/paraglide/messages.js'
import { getLocale } from '@/paraglide/runtime.js'

export interface TimelineEntry {
  id: string
  takenAt: string
  polled: boolean
  // against the snapshot before it, null for the oldest known
  change: {
    gained: number
    lost: number
    moved: number
    changed: number
  } | null
}

const dayOf = (iso: string): string => {
  const date = new Date(iso)
  if (date.toDateString() === new Date().toDateString()) {
    return m.players_timeline_today()
  }
  return new Intl.DateTimeFormat(getLocale(), {
    month: 'short',
    day: 'numeric',
  }).format(date)
}

const timeOf = (iso: string): string => {
  return new Intl.DateTimeFormat(getLocale(), {
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(iso))
}

const optionId = (id: string): string => {
  return `snapshot-${id}`
}

interface StepsProps {
  entries: { id: string }[]
  selectedId: string
  onSelect: (id: string) => void
}

// one snapshot newer or older
export const SnapshotSteps = ({
  entries,
  selectedId,
  onSelect,
}: StepsProps): JSX.Element => {
  const at = entries.findIndex((entry) => {
    return entry.id === selectedId
  })
  const step = (label: string, to: number, Icon: typeof IconChevronLeft) => {
    const next = entries[to]
    return (
      <Button
        variant="plain"
        size="icon"
        aria-label={label}
        title={label}
        disabled={!next}
        onClick={() => {
          if (next) onSelect(next.id)
        }}
      >
        <Icon aria-hidden="true" />
      </Button>
    )
  }
  return (
    <span className="inline-flex items-center gap-0.5 text-[13.5px] text-dim">
      {step(m.players_snapshot_newer(), at - 1, IconChevronLeft)}
      <span className="min-w-[52px] text-center">
        {m.players_snapshot_position({
          index: at + 1,
          total: entries.length,
        })}
      </span>
      {step(m.players_snapshot_older(), at + 1, IconChevronRight)}
    </span>
  )
}

interface Props {
  entries: TimelineEntry[]
  selectedId: string
  onSelect: (id: string) => void
  hasOlder: boolean
  loadingOlder: boolean
  onLoadOlder: () => void
}

export const Timeline = ({
  entries,
  selectedId,
  onSelect,
  hasOlder,
  loadingOlder,
  onLoadOlder,
}: Props): JSX.Element => {
  const mounted = useRef(false)
  const days: { day: string; entries: TimelineEntry[] }[] = []
  for (const entry of entries) {
    const day = dayOf(entry.takenAt)
    const last = days.at(-1)
    if (last?.day === day) last.entries.push(entry)
    else days.push({ day, entries: [entry] })
  }

  useEffect(() => {
    // the page keeps its place when it opens
    if (mounted.current) {
      document
        .getElementById(optionId(selectedId))
        ?.scrollIntoView({ inline: 'nearest', block: 'nearest' })
    }
    mounted.current = true
  }, [selectedId])

  const onKeyDown = (event: KeyboardEvent<HTMLDivElement>): void => {
    const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key]
    if (step === undefined) return
    const at = entries.findIndex((entry) => {
      return entry.id === selectedId
    })
    event.preventDefault()
    const next = entries[at + step]
    if (!next) return
    onSelect(next.id)
    document.getElementById(optionId(next.id))?.focus()
  }

  return (
    <div className="flex items-start gap-3 overflow-x-auto pb-1.5">
      <div
        role="listbox"
        aria-label={m.players_timeline_label()}
        aria-orientation="horizontal"
        onKeyDown={onKeyDown}
        className="flex gap-5"
      >
        {days.map(({ day, entries: inDay }) => {
          return (
            // biome-ignore lint/a11y/useSemanticElements: a listbox groups its options with role group
            <div key={day} role="group" aria-label={day} className="shrink-0">
              <p
                aria-hidden="true"
                className="mb-2.5 text-[13px] font-medium text-dim"
              >
                {day}
              </p>
              <div className="flex">
                {inDay.map((entry) => {
                  const selected = entry.id === selectedId
                  const { change } = entry
                  return (
                    <button
                      key={entry.id}
                      id={optionId(entry.id)}
                      type="button"
                      role="option"
                      aria-selected={selected}
                      tabIndex={selected ? 0 : -1}
                      title={
                        entry.polled
                          ? `${dateTime(entry.takenAt)}\n${m.players_timeline_polled()}`
                          : dateTime(entry.takenAt)
                      }
                      onClick={() => {
                        onSelect(entry.id)
                      }}
                      className={cn(
                        'group relative w-[88px] shrink-0 border-t pt-2.5 pr-2 pb-1 text-left transition-colors duration-150 focus-visible:-outline-offset-2',
                        selected
                          ? 'border-accent text-fg'
                          : 'border-line-2 text-muted hover:text-fg'
                      )}
                    >
                      <span
                        aria-hidden="true"
                        className={cn(
                          'absolute -top-[5px] left-0 size-[9px] rounded-full transition-colors duration-150',
                          selected ? 'bg-accent' : 'bg-line-2 group-hover:bg-fg'
                        )}
                      />
                      <span className="block text-[14px] font-medium">
                        {entry === entries[0]
                          ? m.players_timeline_latest()
                          : timeOf(entry.takenAt)}
                      </span>
                      <span className="block text-[13px] whitespace-nowrap text-dim">
                        {change === null && m.players_timeline_first()}
                        {change &&
                          change.gained + change.lost === 0 &&
                          (change.moved + change.changed === 0
                            ? m.players_timeline_same()
                            : m.players_compare_changed({
                                count: change.moved + change.changed,
                              }))}
                        {change && change.gained > 0 && (
                          <span className="mr-1.5 text-ok">
                            +{change.gained}
                          </span>
                        )}
                        {change && change.lost > 0 && (
                          <span className="text-bad">-{change.lost}</span>
                        )}
                      </span>
                    </button>
                  )
                })}
              </div>
            </div>
          )
        })}
      </div>
      {hasOlder && (
        <Button
          variant="plain"
          size="sm"
          className="mt-[30px]"
          disabled={loadingOlder}
          onClick={onLoadOlder}
        >
          {m.players_snapshot_load_older()}
        </Button>
      )}
    </div>
  )
}
