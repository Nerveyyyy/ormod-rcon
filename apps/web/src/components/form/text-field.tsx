import type { ComponentProps, JSX, ReactNode } from 'react'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'
import { useFieldContext } from './form-context'

type InputProps = Omit<
  ComponentProps<typeof Input>,
  'id' | 'variant' | 'className' | 'value' | 'onChange' | 'onBlur'
>

interface Props extends InputProps {
  id: string
  label: ReactNode
  // auth is the filled input on the sign-in card
  variant?: 'dashboard' | 'auth'
  className?: string
  labelClassName?: string
  inputClassName?: string
  hint?: string
  // an icon puts the input in a row with a screen-reader-only label
  icon?: ReactNode
  trailing?: ReactNode
}

export const TextField = ({
  id,
  label,
  variant = 'dashboard',
  className,
  labelClassName,
  inputClassName,
  hint,
  icon,
  trailing,
  ...inputProps
}: Props): JSX.Element => {
  const field = useFieldContext<string>()
  const first = field.state.meta.errors[0]
  const message = typeof first === 'string' ? first : undefined
  const showHint = hint !== undefined && !message
  let describedBy: string | undefined
  if (message) describedBy = `${id}-error`
  else if (showHint) describedBy = `${id}-hint`

  const messages = (
    <>
      {message && (
        <p id={`${id}-error`} className="text-xs text-destructive">
          {message}
        </p>
      )}
      {showHint && (
        <p id={`${id}-hint`} className="text-xs text-muted-foreground">
          {hint}
        </p>
      )}
    </>
  )

  const input = (
    <Input
      {...inputProps}
      id={id}
      variant={variant === 'auth' ? 'filled' : undefined}
      className={inputClassName}
      aria-invalid={message ? true : undefined}
      aria-describedby={describedBy}
      value={field.state.value}
      onBlur={field.handleBlur}
      onChange={(e) => {
        field.handleChange(e.target.value)
      }}
    />
  )

  if (icon) {
    return (
      <>
        <div className="group relative flex items-center">
          <label className="sr-only" htmlFor={id}>
            {label}
          </label>
          <span
            className="pointer-events-none absolute left-3 inline-flex text-foreground/40 transition-colors group-focus-within:text-primary"
            aria-hidden="true"
          >
            {icon}
          </span>
          {input}
          {trailing}
        </div>
        {messages}
      </>
    )
  }

  return (
    <div
      className={cn(
        variant === 'auth' ? 'auth-form-group' : 'space-y-1.5',
        className
      )}
    >
      <Label htmlFor={id} className={labelClassName}>
        {label}
      </Label>
      {input}
      {messages}
    </div>
  )
}
