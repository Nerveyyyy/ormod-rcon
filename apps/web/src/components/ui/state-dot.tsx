import type { JSX } from 'react'
import { cn } from '@/lib/utils'

export type Tone = 'ok' | 'watch' | 'bad' | 'offline' | 'restarting'

const TONE_TEXT = {
  ok: 'text-ok',
  watch: 'text-watch',
  bad: 'text-bad',
  offline: 'text-offline',
  restarting: 'text-restarting',
} satisfies Record<Tone, string>

interface Props {
  tone: Tone
  label: string
  // the dot alone, the label goes to screen readers
  hideLabel?: boolean
  live?: boolean
  className?: string
}

export const StateDot = ({
  tone,
  label,
  hideLabel = false,
  live = false,
  className,
}: Props): JSX.Element => {
  return (
    <span
      className={cn(
        'inline-flex items-center gap-2 font-medium',
        TONE_TEXT[tone],
        className
      )}
    >
      <span
        aria-hidden="true"
        className={cn(
          'size-2 shrink-0 rounded-full bg-current',
          live && 'live-pulse'
        )}
      />
      <span className={cn(hideLabel && 'sr-only')}>{label}</span>
    </span>
  )
}
