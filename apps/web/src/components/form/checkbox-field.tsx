import type { ComponentProps, JSX, ReactNode } from 'react'
import { Label } from '@/components/ui/label'
import { SettingRow } from '@/components/ui/setting-row'
import { Toggle } from '@/components/ui/toggle'
import { useFieldContext } from './form-context'

interface Props
  extends Omit<
    ComponentProps<'input'>,
    'type' | 'checked' | 'onChange' | 'onBlur'
  > {
  id: string
  label: ReactNode
  variant?: 'dashboard' | 'auth'
  // a switch in a settings row
  row?: boolean
  hint?: ReactNode
  changed?: boolean
}

export const CheckboxField = ({
  id,
  label,
  variant = 'dashboard',
  row = false,
  hint,
  changed,
  className,
  ...inputProps
}: Props): JSX.Element => {
  const field = useFieldContext<boolean>()

  if (row) {
    return (
      <SettingRow label={label} htmlFor={id} hint={hint} changed={changed}>
        <Toggle
          id={id}
          checked={field.state.value}
          disabled={inputProps.disabled}
          onChange={field.handleChange}
        />
      </SettingRow>
    )
  }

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
