import { Slot } from '@radix-ui/react-slot'
import type { VariantProps } from 'class-variance-authority'
import { cva } from 'class-variance-authority'
import type { ComponentProps, JSX } from 'react'
import { cn } from '@/lib/utils'

const buttonVariants = cva(
  'inline-flex shrink-0 items-center justify-center gap-2 whitespace-nowrap rounded-lg font-medium transition-[color,background-color,border-color,translate] duration-150 ease-out active:translate-y-px disabled:pointer-events-none [&_svg]:shrink-0',
  {
    variants: {
      variant: {
        ghost:
          'border border-fg/30 bg-shade/30 text-fg hover:border-fg/60 disabled:border-line disabled:text-dim',
        light:
          'bg-fg font-semibold text-accent-ink hover:bg-title disabled:bg-t2/40 disabled:text-ground',
        danger:
          'bg-bad font-semibold text-accent-ink hover:bg-bad/90 disabled:bg-t2/40 disabled:text-ground',
        plain:
          'text-muted hover:bg-fg/5 hover:text-fg disabled:text-dim aria-expanded:bg-fg/5 aria-expanded:text-fg',
        // the sign-in screens keep their own buttons
        glow: 'rounded-[5px] border border-accent bg-accent font-semibold tracking-[0.3px] text-accent-ink shadow-[0_8px_24px_color-mix(in_srgb,var(--accent)_25%,transparent)] hover:border-accent-bright hover:bg-accent-bright disabled:opacity-50',
        subtle:
          'rounded-[5px] border border-fg/12 bg-transparent font-semibold text-fg hover:border-accent hover:text-title focus-visible:border-accent disabled:opacity-50',
        muted:
          'rounded-[5px] text-fg/45 hover:bg-accent/10 hover:text-accent focus-visible:bg-accent/10 focus-visible:text-accent',
      },
      size: {
        default: 'h-10 px-4 text-[14.5px] [&_svg]:size-[18px]',
        sm: 'h-[34px] px-3 text-sm [&_svg]:size-4',
        md: 'h-10 px-[22px] text-sm',
        lg: 'h-11 px-[22px] text-sm',
        icon: 'size-[30px] rounded-md [&_svg]:size-[18px]',
      },
    },
    defaultVariants: {
      variant: 'ghost',
      size: 'default',
    },
  }
)

interface Props
  extends ComponentProps<'button'>,
    VariantProps<typeof buttonVariants> {
  asChild?: boolean
}

export const Button = ({
  className,
  variant,
  size,
  asChild = false,
  ...props
}: Props): JSX.Element => {
  const Comp = asChild ? Slot : 'button'
  return (
    <Comp
      data-slot="button"
      className={cn(buttonVariants({ variant, size, className }))}
      {...props}
    />
  )
}
