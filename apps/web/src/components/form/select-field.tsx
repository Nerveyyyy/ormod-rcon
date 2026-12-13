import { IconChevronDown } from '@tabler/icons-react'
import type { ComponentProps, JSX, ReactNode } from 'react'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'
import { useFieldContext } from './form-context'

interface Props
  extends Omit<
    ComponentProps<'select'>,
    'id' | 'value' | 'onChange' | 'onBlur' | 'children'
  > {
  id: string
  label: ReactNode
  options: { value: string; label: string }[]
}

export const SelectField = ({
  id,
  label,
  options,
  className,
  ...selectProps
}: Props): JSX.Element => {
  const field = useFieldContext<string>()
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id}>{label}</Label>
      <div className="relative">
        <select
          {...selectProps}
          id={id}
          value={field.state.value}
          onBlur={field.handleBlur}
          onChange={(event) => {
            field.handleChange(event.target.value)
          }}
          className={cn(
            'h-[38px] w-full appearance-none rounded-lg border border-line-2 bg-side pr-9 pl-3 text-[14.5px] text-fg transition-[border-color,box-shadow] duration-150 focus-visible:border-accent focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent)_20%,transparent)] focus-visible:outline-none',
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
        <IconChevronDown
          size={16}
          aria-hidden="true"
          className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-dim"
        />
      </div>
    </div>
  )
}
