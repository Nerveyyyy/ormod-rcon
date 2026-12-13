import type { JSX, ReactNode } from 'react'
import { cn } from '@/lib/utils'

interface Props {
  className?: string
  children: ReactNode
}

export const EmptyState = ({ className, children }: Props): JSX.Element => {
  return <p className={cn('py-3 text-sm text-muted', className)}>{children}</p>
}
