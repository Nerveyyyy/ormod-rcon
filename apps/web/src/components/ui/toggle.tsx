import type { ComponentProps, JSX } from 'react'
import { cn } from '@/lib/utils'

interface Props
  extends Omit<ComponentProps<'button'>, 'onChange' | 'role' | 'type'> {
  checked: boolean
  onChange: (checked: boolean) => void
}

export const Toggle = ({
  checked,
  onChange,
  className,
  ...props
}: Props): JSX.Element => {
  return (
    <button
      {...props}
      type="button"
      role="switch"
      aria-checked={checked}
      onClick={() => {
        onChange(!checked)
      }}
      className={cn(
        'relative h-6 w-[42px] shrink-0 rounded-full transition-colors duration-150 disabled:cursor-not-allowed disabled:opacity-50',
        checked ? 'bg-accent' : 'bg-line-2',
        className
      )}
    >
      <span
        className={cn(
          'absolute top-0.5 left-0.5 size-5 rounded-full bg-fg transition-transform duration-150 ease-out',
          checked && 'translate-x-[18px]'
        )}
      />
    </button>
  )
}
