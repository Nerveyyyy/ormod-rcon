import type { JSX, ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { DialogActions } from '@/components/ui/dialog'
import { FormError } from '@/components/ui/form-error'
import { errorMessage } from '@/lib/errors'
import { m } from '@/paraglide/messages.js'

interface Props {
  error: unknown
  pending: boolean
  submitLabel: string
  danger?: boolean
  onCancel: () => void
  children: ReactNode
}

// the error, the fields and the buttons of an action dialog's form
export const DialogBody = ({
  error,
  pending,
  submitLabel,
  danger = false,
  onCancel,
  children,
}: Props): JSX.Element => {
  return (
    <>
      {error !== null && error !== undefined && (
        <FormError>{errorMessage(error)}</FormError>
      )}
      {children}
      <DialogActions>
        <Button type="button" variant="plain" onClick={onCancel}>
          {m.common_cancel()}
        </Button>
        <Button
          type="submit"
          variant={danger ? 'danger' : 'light'}
          disabled={pending}
        >
          {submitLabel}
        </Button>
      </DialogActions>
    </>
  )
}

export const requiredText = (max: number, message: string) => {
  return ({ value }: { value: string }): string | undefined => {
    const length = value.trim().length
    return length < 1 || length > max ? message : undefined
  }
}
