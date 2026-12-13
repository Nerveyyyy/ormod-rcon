import type { ComponentProps, JSX, ReactNode } from 'react'
import { Label } from '@/components/ui/label'
import { useFieldContext } from './form-context'

interface Props
  extends Omit<
    ComponentProps<'input'>,
    'type' | 'checked' | 'onChange' | 'onBlur'
  > {
  id: string
  label: ReactNode
  variant?: 'dashboard' | 'auth'
}

export const CheckboxField = ({
  id,
  label,
  variant = 'dashboard',
  className,
  ...inputProps
}: Props): JSX.Element => {
  const field = useFieldContext<boolean>()
  const input = (
    <input
      {...inputProps}
      id={id}
      type="checkbox"
      className={className}
      checked={field.state.value}
      onBlur={field.handleBlur}
      onChange={(e) => {
        field.handleChange(e.target.checked)
      }}
    />
  )

  if (variant === 'auth') {
    return (
      <Label htmlFor={id}>
        {input} {label}
      </Label>
    )
  }

  return (
    <div className="flex items-center gap-2">
      {input}
      <Label htmlFor={id}>{label}</Label>
    </div>
  )
}
