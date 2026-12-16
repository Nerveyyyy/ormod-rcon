import type { JSX, ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface Props {
  title: string
  count?: number | string
  id?: string
  className?: string
  // actions or a small link, on the heading's baseline
  children?: ReactNode
}

export const SectionHeading = ({
  title,
  count,
  id,
  className,
  children,
}: Props): JSX.Element => {
  return (
    <div
      className={cn(
        'flex min-h-[34px] items-center justify-between gap-4',
        className
      )}
    >
      <h2 id={id} className="text-[17px] font-semibold text-fg">
        {title}
        {count !== undefined && (
          <span className="ml-2 font-normal text-dim">{count}</span>
        )}
      </h2>
      {children}
    </div>
  )
}
