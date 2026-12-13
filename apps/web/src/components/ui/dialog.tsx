import type { JSX, ReactNode } from 'react'
import { useEffect, useId, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { FormError } from '@/components/ui/form-error'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { errorMessage } from '@/lib/errors'
import { cn } from '@/lib/utils'
import { m } from '@/paraglide/messages.js'

interface Props {
  open: boolean
  onClose: () => void
  title: string
  description?: ReactNode
  wide?: boolean
  children: ReactNode
}

export const Dialog = ({
  open,
  onClose,
  title,
  description,
  wide = false,
  children,
}: Props): JSX.Element => {
  const ref = useRef<HTMLDialogElement>(null)
  const titleId = useId()

  useEffect(() => {
    const dialog = ref.current
    if (!dialog) return
    if (open && !dialog.open) dialog.showModal()
    if (!open && dialog.open) dialog.close()
  }, [open])

  return (
    // biome-ignore lint/a11y/useKeyWithClickEvents: the backdrop click mirrors Escape, which the dialog handles natively
    <dialog
      ref={ref}
      aria-labelledby={titleId}
      onClose={onClose}
      onClick={(event) => {
        // the dialog itself is only hit on the backdrop
        if (event.target === event.currentTarget) onClose()
      }}
      className={cn(
        'dialog m-auto max-h-[calc(100dvh-32px)] w-[calc(100vw-32px)] rounded-xl border border-line bg-dialog p-0 text-fg shadow-[var(--float-shadow)]',
        wide ? 'max-w-[680px]' : 'max-w-[460px]'
      )}
    >
      {open && (
        <div className="space-y-5 p-6">
          <header className="space-y-1.5">
            <h2 id={titleId} className="text-[19px] font-semibold text-fg">
              {title}
            </h2>
            {description && (
              <div className="text-sm text-muted">{description}</div>
            )}
          </header>
          {children}
        </div>
      )}
    </dialog>
  )
}

export const DialogActions = ({
  children,
}: {
  children: ReactNode
}): JSX.Element => {
  return <div className="flex justify-end gap-2 pt-1">{children}</div>
}

interface ConfirmProps {
  open: boolean
  onClose: () => void
  title: string
  description?: ReactNode
  confirmLabel: string
  pendingLabel?: string
  pending?: boolean
  error?: unknown
  onConfirm: () => void
  // the target's name, typed out before the button enables
  confirmText?: string
  danger?: boolean
}

export const ConfirmDialog = ({
  open,
  onClose,
  title,
  description,
  confirmLabel,
  pendingLabel,
  pending = false,
  error,
  onConfirm,
  confirmText,
  danger = false,
}: ConfirmProps): JSX.Element => {
  const [typed, setTyped] = useState('')
  const inputId = useId()
  const ready = confirmText === undefined || typed === confirmText

  useEffect(() => {
    if (open) setTyped('')
  }, [open])

  return (
    <Dialog
      open={open}
      onClose={onClose}
      title={title}
      description={description}
    >
      <form
        className="space-y-4"
        onSubmit={(event) => {
          event.preventDefault()
          if (ready && !pending) onConfirm()
        }}
      >
        {error !== undefined && error !== null && (
          <FormError>{errorMessage(error)}</FormError>
        )}
        {confirmText !== undefined && (
          <div className="space-y-1.5">
            <Label htmlFor={inputId}>
              {m.ui_confirm_type({ name: confirmText })}
            </Label>
            <Input
              id={inputId}
              value={typed}
              autoFocus
              autoComplete="off"
              spellCheck={false}
              className="w-full bg-ground"
              onChange={(event) => {
                setTyped(event.target.value)
              }}
            />
          </div>
        )}
        <DialogActions>
          <Button
            type="button"
            variant="plain"
            autoFocus={confirmText === undefined}
            onClick={onClose}
          >
            {m.common_cancel()}
          </Button>
          <Button
            type="submit"
            variant={danger ? 'danger' : 'light'}
            disabled={!ready || pending}
          >
            {pending && pendingLabel ? pendingLabel : confirmLabel}
          </Button>
        </DialogActions>
      </form>
    </Dialog>
  )
}
