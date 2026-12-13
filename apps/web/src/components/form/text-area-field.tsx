import type { ComponentProps, JSX, ReactNode } from 'react'
import { Label } from '@/components/ui/label'
import { cn } from '@/lib/utils'
import { useFieldContext } from './form-context'

interface Props
  extends Omit<
    ComponentProps<'textarea'>,
    'id' | 'value' | 'onChange' | 'onBlur'
  > {
  id: string
  label: ReactNode
  hint?: string
  // the label stays for screen readers only
  hideLabel?: boolean
}

export const TextAreaField = ({
  id,
  label,
  hint,
  hideLabel = false,
  className,
  rows = 3,
  ...props
}: Props): JSX.Element => {
  const field = useFieldContext<string>()
  const first = field.state.meta.errors[0]
  const message = typeof first === 'string' ? first : undefined
  const showHint = hint !== undefined && !message
  let describedBy: string | undefined
  if (message) describedBy = `${id}-error`
  else if (showHint) describedBy = `${id}-hint`

  return (
    <div className="space-y-1.5">
      <Label htmlFor={id} className={cn(hideLabel && 'sr-only')}>
        {label}
      </Label>
      <textarea
        {...props}
        id={id}
        rows={rows}
        aria-invalid={message ? true : undefined}
        aria-describedby={describedBy}
        value={field.state.value}
        onBlur={field.handleBlur}
        onChange={(event) => {
          field.handleChange(event.target.value)
        }}
        className={cn(
          'block w-full resize-y rounded-lg border border-line-2 bg-side px-3 py-2 text-[14.5px] leading-normal text-fg transition-[border-color,box-shadow] duration-150 placeholder:text-dim focus-visible:border-accent focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent)_20%,transparent)] focus-visible:outline-none',
          className
        )}
      />
      {message && (
        <p id={`${id}-error`} className="text-xs text-bad">
          {message}
        </p>
      )}
      {showHint && (
        <p id={`${id}-hint`} className="text-xs text-muted">
          {hint}
        </p>
      )}
    </div>
  )
}
