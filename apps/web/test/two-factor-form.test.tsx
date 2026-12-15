import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { verifyTotp, verifyBackupCode, signInPasskey } = vi.hoisted(() => {
  return {
    verifyTotp: vi.fn(),
    verifyBackupCode: vi.fn(),
    signInPasskey: vi.fn(),
  }
})

vi.mock('@/lib/auth-client', async () => {
  const { mockAuthClient } = await import('./helpers/auth-client')
  return mockAuthClient({
    signIn: { passkey: signInPasskey },
    twoFactor: { verifyTotp, verifyBackupCode },
  })
})

import { TwoFactorForm } from '@/features/auth/two-factor-form'
import { wrap } from './helpers/wrap'

describe('TwoFactorForm', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('verifies a TOTP code with the trust-device flag and completes', async () => {
    verifyTotp.mockResolvedValue({ data: {}, error: null })
    const onComplete = vi.fn()
    render(wrap(<TwoFactorForm onComplete={onComplete} onBack={vi.fn()} />))

    fireEvent.change(screen.getByLabelText(/authentication code/i), {
      target: { value: '123456' },
    })
    fireEvent.click(screen.getByLabelText(/trust this device/i))
    fireEvent.click(screen.getByRole('button', { name: /verify/i }))

    await waitFor(() => {
      expect(onComplete).toHaveBeenCalledOnce()
    })
    expect(verifyTotp).toHaveBeenCalledWith({
      code: '123456',
      trustDevice: true,
    })
  })

  it('uses the backup-code path when toggled', async () => {
    verifyBackupCode.mockResolvedValue({ data: {}, error: null })
    render(wrap(<TwoFactorForm onComplete={vi.fn()} onBack={vi.fn()} />))

    fireEvent.click(screen.getByRole('button', { name: /use a backup code/i }))
    fireEvent.change(screen.getByLabelText(/backup code/i), {
      target: { value: 'abcd-efgh' },
    })
    fireEvent.click(screen.getByRole('button', { name: /verify/i }))

    await waitFor(() => {
      expect(verifyBackupCode).toHaveBeenCalledWith({ code: 'abcd-efgh' })
    })
  })

  it('focuses the code input on mount', () => {
    render(wrap(<TwoFactorForm onComplete={vi.fn()} onBack={vi.fn()} />))

    expect(document.activeElement).toBe(
      screen.getByLabelText(/authentication code/i)
    )
  })

  it('signs in with a passkey instead of the code', async () => {
    signInPasskey.mockResolvedValue({ data: {}, error: null })
    const onComplete = vi.fn()
    render(wrap(<TwoFactorForm onComplete={onComplete} onBack={vi.fn()} />))

    fireEvent.click(
      screen.getByRole('button', { name: /use a passkey instead/i })
    )

    await waitFor(() => {
      expect(onComplete).toHaveBeenCalledOnce()
    })
    expect(verifyTotp).not.toHaveBeenCalled()
  })

  it('offers only what the challenge allows', () => {
    render(
      wrap(
        <TwoFactorForm
          passkey={false}
          trustDevice={false}
          onComplete={vi.fn()}
          onBack={vi.fn()}
        />
      )
    )
    expect(
      screen.queryByRole('button', { name: /use a passkey instead/i })
    ).toBeNull()
    expect(screen.queryByLabelText(/trust this device/i)).toBeNull()
  })

  it('goes back without submitting', () => {
    const onBack = vi.fn()
    render(wrap(<TwoFactorForm onComplete={vi.fn()} onBack={onBack} />))

    fireEvent.click(screen.getByRole('button', { name: /back to sign in/i }))

    expect(onBack).toHaveBeenCalledOnce()
    expect(verifyTotp).not.toHaveBeenCalled()
    expect(verifyBackupCode).not.toHaveBeenCalled()
  })
})
