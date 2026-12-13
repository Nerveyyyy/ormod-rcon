import { fireEvent, render, screen } from '@testing-library/react'
import { beforeAll, describe, expect, it, vi } from 'vitest'
import { ConfirmDialog } from '@/components/ui/dialog'

beforeAll(() => {
  // jsdom has no modal dialogs
  HTMLDialogElement.prototype.showModal = function showModal(): void {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function close(): void {
    this.open = false
  }
})

describe('ConfirmDialog', () => {
  it('enables the button only once the exact name is typed', () => {
    const onConfirm = vi.fn()
    render(
      <ConfirmDialog
        open
        onClose={vi.fn()}
        title="Shut down Brazen EU1?"
        confirmText="Brazen EU1"
        confirmLabel="Shut down"
        danger
        onConfirm={onConfirm}
      />
    )
    const button = screen.getByRole('button', { name: 'Shut down' })
    const input = screen.getByLabelText('Type Brazen EU1 to confirm')
    expect(button).toHaveProperty('disabled', true)

    fireEvent.change(input, { target: { value: 'brazen eu1' } })
    expect(button).toHaveProperty('disabled', true)
    fireEvent.submit(input)
    expect(onConfirm).not.toHaveBeenCalled()

    fireEvent.change(input, { target: { value: 'Brazen EU1' } })
    expect(button).toHaveProperty('disabled', false)
    fireEvent.click(button)
    expect(onConfirm).toHaveBeenCalledOnce()
  })

  it('confirms at once without a name to type', () => {
    const onConfirm = vi.fn()
    render(
      <ConfirmDialog
        open
        onClose={vi.fn()}
        title="Respawn loot?"
        confirmLabel="Respawn loot"
        onConfirm={onConfirm}
      />
    )
    fireEvent.click(screen.getByRole('button', { name: 'Respawn loot' }))
    expect(onConfirm).toHaveBeenCalledOnce()
  })
})
