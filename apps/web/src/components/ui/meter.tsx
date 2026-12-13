import type { JSX } from 'react'
import type { Tone } from '@/components/ui/state-dot'
import { cn } from '@/lib/utils'

const TONE_FILL = {
  ok: 'bg-ok',
  watch: 'bg-watch',
  bad: 'bg-bad',
  offline: 'bg-offline',
  restarting: 'bg-restarting',
} satisfies Record<Tone, string>

interface Props {
  label: string
  value: number
  max: number
  tone: Tone
  // a tick on the track marking the budget or limit
  budget?: number
  mini?: boolean
  className?: string
}

const percent = (value: number, max: number): string => {
  return `${Math.min(100, Math.max(0, (value / max) * 100))}%`
}

export const Meter = ({
  label,
  value,
  max,
  tone,
  budget,
  mini = false,
  className,
}: Props): JSX.Element => {
  return (
    // biome-ignore lint/a11y/useSemanticElements: a native meter cannot draw the budget tick
    <div
      role="meter"
      aria-label={label}
      aria-valuemin={0}
      aria-valuemax={max}
      aria-valuenow={Math.min(value, max)}
      className={cn(
        'relative w-full rounded-[3px] bg-line',
        mini ? 'h-1' : 'h-2',
        className
      )}
    >
      <div
        className={cn(
          'h-full rounded-[3px] transition-[width] duration-300 ease-out',
          TONE_FILL[tone]
        )}
        style={{ width: percent(value, max) }}
      />
      {budget !== undefined && (
        <div
          aria-hidden="true"
          className="absolute -top-1 -bottom-1 w-0.5 -translate-x-1/2 rounded-full bg-fg"
          style={{ left: percent(budget, max) }}
        />
      )}
    </div>
  )
}
