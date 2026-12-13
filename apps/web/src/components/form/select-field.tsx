import type { ComponentProps, JSX, ReactNode } from 'react'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'
import { useFieldContext } from './form-context'

interface Props
  extends Omit<
    ComponentProps<'select'>,
    'id' | 'value' | 'onChange' | 'onBlur'
  > {
  id: string
  label: ReactNode
  labelClassName?: string
}

export const SelectField = ({
  id,
  label,
  className,
  labelClassName,
  children,
  ...selectProps
}: Props): JSX.Element => {
  const field = useFieldContext<string>()
  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className={labelClassName}>
        {label}
      </Label>
      <select
        {...selectProps}
        id={id}
        className={cn(
          'flex h-9 w-full rounded-md border border-input bg-transparent px-3 py-1 text-sm text-foreground shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring disabled:cursor-not-allowed disabled:opacity-50',
          className
        )}
        value={field.state.value}
        onBlur={field.handleBlur}
        onChange={(e) => {
          field.handleChange(e.target.value)
        }}
      >
        {children}
      </select>
    </div>
  )
}
