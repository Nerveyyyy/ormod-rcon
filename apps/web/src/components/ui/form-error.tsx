import type { ComponentProps, JSX } from 'react'
import { cn } from '@/lib/utils'

export const FormError = ({
  className,
  ...props
}: ComponentProps<'div'>): JSX.Element => {
  return (
    <div
      role="alert"
      className={cn(
        'w-full rounded-lg border border-bad/40 bg-bad/10 px-3 py-2 text-sm leading-normal text-bad',
        className
      )}
      {...props}
    />
  )
}
