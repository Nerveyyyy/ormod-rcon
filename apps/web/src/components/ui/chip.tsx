import type { ComponentProps, JSX, ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface Props {
  tone?: 'default' | 'watch'
  className?: string
  children: ReactNode
}

// context next to a title, or a flag on a player row
export const Chip = ({
  tone = 'default',
  className,
  children,
}: Props): JSX.Element => {
  return (
    <span
      className={cn(
        'inline-flex h-[26px] shrink-0 items-center gap-1.5 rounded-full border px-2.5 text-[13px] font-medium whitespace-nowrap [&_svg]:size-3.5',
        tone === 'watch'
          ? 'border-watch/45 text-watch'
          : 'border-line-2 text-muted',
        className
      )}
    >
      {children}
    </span>
  )
}

interface FilterChipProps extends ComponentProps<'button'> {
  active: boolean
  count?: number
}

export const FilterChip = ({
  active,
  count,
  className,
  children,
  ...props
}: FilterChipProps): JSX.Element => {
  return (
    <button
      type="button"
      aria-pressed={active}
      className={cn(
        'inline-flex h-[34px] items-center gap-1.5 rounded-full border px-3.5 text-sm font-medium transition-colors duration-150 ease-out',
        active
          ? 'border-accent text-accent'
          : 'border-line-2 text-muted hover:border-fg/40 hover:text-fg',
        className
      )}
      {...props}
    >
      {children}
      {count !== undefined && (
        <span className="font-normal opacity-75">{count}</span>
      )}
    </button>
  )
}
