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
        'w-full rounded-[4px] border border-destructive-dim bg-destructive-deep/35 px-[13px] py-[9px] font-mono text-xs leading-[1.5] text-destructive',
        className
      )}
      {...props}
    />
  )
}
