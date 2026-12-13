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
          'h-9 rounded-md border border-input bg-transparent px-3 py-1 text-sm text-foreground shadow-sm placeholder:text-muted-foreground focus-visible:ring-2 focus-visible:ring-ring',
        filled:
          'rounded-[5px] border border-white/8 bg-glass/65 px-3.5 py-[13px] font-mono text-[13px] text-bright placeholder:text-foreground/32 focus-visible:border-primary focus-visible:bg-glass/88',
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
