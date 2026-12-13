import type { JSX, ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface Props {
  items: { label: string; value: ReactNode }[]
  className?: string
}

export const KeyValue = ({ items, className }: Props): JSX.Element => {
  return (
    <dl className={cn('divide-y divide-line text-[14.5px]', className)}>
      {items.map((item) => {
        return (
          <div
            key={item.label}
            className="flex items-baseline justify-between gap-4 py-2"
          >
            <dt className="text-muted">{item.label}</dt>
            <dd className="text-right font-medium text-fg">{item.value}</dd>
          </div>
        )
      })}
    </dl>
  )
}
