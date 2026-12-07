import type { ComponentProps, JSX } from 'react'
import { cn } from '@/lib/utils'

export const Label = ({
  className,
  ...props
}: ComponentProps<'label'>): JSX.Element => {
  return (
    // biome-ignore lint/a11y/noLabelWithoutControl: association comes from the caller's htmlFor
    <label
      className={cn(
        'text-xs leading-[1.5] font-semibold text-foreground',
        className
      )}
      {...props}
    />
  )
}
