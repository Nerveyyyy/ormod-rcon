import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'
import type { ComponentProps, JSX } from 'react'
import { cn } from '@/lib/utils'

const inputVariants = cva(
  'flex w-full transition-colors focus-visible:outline-none disabled:cursor-not-allowed disabled:opacity-50',
  {
    variants: {
      variant: {
        default:
          'h-[38px] rounded-lg border border-line-2 bg-side px-3 text-[14.5px] text-fg transition-[border-color,box-shadow] duration-150 placeholder:text-dim focus-visible:border-accent focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent)_20%,transparent)]',
        filled:
          'rounded-[5px] border border-fg/8 bg-glass/65 px-3.5 py-[13px] text-sm text-title placeholder:text-fg/40 focus-visible:border-accent focus-visible:bg-glass/88',
      },
    },
    defaultVariants: {
      variant: 'default',
    },
  }
)

interface Props
  extends ComponentProps<'input'>,
    VariantProps<typeof inputVariants> {}

export const Input = ({
  className,
  type,
  variant,
  ...props
}: Props): JSX.Element => {
  return (
    <input
      type={type}
      data-slot="input"
      className={cn(inputVariants({ variant }), className)}
      {...props}
    />
  )
}
