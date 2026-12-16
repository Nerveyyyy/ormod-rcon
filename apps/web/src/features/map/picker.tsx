import { IconSelector } from '@tabler/icons-react'
import type { JSX } from 'react'
import { cn } from '@/lib/utils'

interface Props<T extends string> {
  label: string
  value: T
  options: { value: T; label: string }[]
  onChange: (value: T) => void
  className?: string
}

export const Picker = <T extends string>({
  label,
  value,
  options,
  onChange,
  className,
}: Props<T>): JSX.Element => {
  return (
    <div className="relative">
      <select
        aria-label={label}
        value={value}
        onChange={(event) => {
          onChange(event.target.value as T)
        }}
        className={cn(
          'w-full appearance-none rounded-lg border border-line-2 bg-raised pr-9 pl-3 font-medium text-fg transition-[border-color,box-shadow] duration-150 focus-visible:border-accent focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent)_20%,transparent)] focus-visible:outline-none',
          className
        )}
      >
        {options.map((option) => {
          return (
            <option key={option.value} value={option.value}>
              {option.label}
            </option>
          )
        })}
      </select>
      <IconSelector
        size={16}
        aria-hidden="true"
        className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-dim"
      />
    </div>
  )
}
