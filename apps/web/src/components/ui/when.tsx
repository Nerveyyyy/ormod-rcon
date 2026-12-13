import type { JSX } from 'react'
import { dateTime, timeAgo } from '@/lib/time'
import { cn } from '@/lib/utils'

interface Props {
  iso: string
  // the relative part alone, the full date stays in the tooltip
  short?: boolean
  className?: string
}

// "Oct 7, 03:26 · 65d ago"
export const When = ({ iso, short = false, className }: Props): JSX.Element => {
  const absolute = dateTime(iso)
  return (
    <time
      dateTime={iso}
      title={absolute}
      className={cn('whitespace-nowrap', className)}
    >
      {!short && <span>{absolute} · </span>}
      <span className="text-dim">{timeAgo(iso)}</span>
    </time>
  )
}
