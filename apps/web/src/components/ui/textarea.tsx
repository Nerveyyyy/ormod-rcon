import type { ComponentProps, JSX } from 'react'
import { cn } from '@/lib/utils'

export const Textarea = ({
  className,
  ...props
}: ComponentProps<'textarea'>): JSX.Element => {
  return (
    <textarea
      data-slot="textarea"
      className={cn(
        'flex min-h-24 w-full rounded-lg border border-line-2 bg-side px-3 py-2 text-[14.5px] text-fg transition-[border-color,box-shadow] duration-150 placeholder:text-dim focus-visible:border-accent focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent)_20%,transparent)] focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50',
        className
      )}
      {...props}
    />
  )
}
