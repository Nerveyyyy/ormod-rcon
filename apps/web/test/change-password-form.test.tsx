import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { changePassword, changeEmail, success } = vi.hoisted(() => {
  return { changePassword: vi.fn(), changeEmail: vi.fn(), success: vi.fn() }
})

vi.mock('@/lib/auth-client', async () => {
  const { mockAuthClient } = await import('./helpers/auth-client')
  return mockAuthClient({ changePassword, changeEmail })
})

vi.mock('sonner', () => {
  return { toast: { success } }
})

import { ChangePasswordForm } from '@/features/auth/change-password-form'
import { wrap } from './helpers/wrap'

const session = (mustChangePassword: boolean): unknown => {
  return {
    user: { id: 'u1', email: 'admin@ormod.local', mustChangePassword },
    session: { id: 's1' },
  }
}

const fill = (current: string, next: string): void => {
  fireEvent.change(screen.getByLabelText(/current password/i), {
    target: { value: current },
  })
  fireEvent.change(screen.getByLabelText(/^new password/i), {
    target: { value: next },
  })
}

const submit = (): void => {
  fireEvent.click(screen.getByRole('button', { name: /update password/i }))
}

describe('ChangePasswordForm', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  describe('auth variant', () => {
    it('focuses the current password input on mount', () => {
      render(
        wrap(
          <ChangePasswordForm variant="auth" onComplete={vi.fn()} />,
          session(true)
        )
      )

      expect(document.activeElement).toBe(
        screen.getByLabelText(/current password/i)
      )
    })

    it('submits current and new password then completes', async () => {
      changePassword.mockResolvedValue({ data: {}, error: null })
      const onComplete = vi.fn()
      render(
        wrap(
          <ChangePasswordForm variant="auth" onComplete={onComplete} />,
          session(true)
        )
      )

      fill('old-pw', 'new-pw-123')
      submit()

      await waitFor(() => {
        expect(onComplete).toHaveBeenCalledOnce()
      })
      expect(changePassword).toHaveBeenCalledWith({
        currentPassword: 'old-pw',
        newPassword: 'new-pw-123',
        revokeOtherSessions: true,
      })
    })

    it('has no email field and never changes the email', async () => {
      changePassword.mockResolvedValue({ data: {}, error: null })
      const onComplete = vi.fn()
      render(
        wrap(
          <ChangePasswordForm variant="auth" onComplete={onComplete} />,
          session(true)
        )
      )

      expect(screen.queryByLabelText(/^email/i)).toBeNull()
      fill('old-pw', 'new-pw-123')
      submit()

      await waitFor(() => {
        expect(onComplete).toHaveBeenCalledOnce()
      })
      expect(changeEmail).not.toHaveBeenCalled()
    })

    it('refuses a new password equal to the current one', async () => {
      render(
        wrap(
          <ChangePasswordForm variant="auth" onComplete={vi.fn()} />,
          session(true)
        )
      )

      fill('same-pw-123', 'same-pw-123')
      submit()

      expect(
        await screen.findByText(/different from your current/i)
      ).toBeTruthy()
      expect(changePassword).not.toHaveBeenCalled()
    })

    it('shows an inline error when the change fails', async () => {
      changePassword.mockResolvedValue({
        data: null,
        error: {
          status: 400,
          message: 'raw server text',
          code: 'PASSWORD_TOO_SHORT',
        },
      })
      render(
        wrap(
          <ChangePasswordForm variant="auth" onComplete={vi.fn()} />,
          session(true)
        )
      )

      fill('old-pw', 'x')
      submit()

      expect(await screen.findByText(/password is too short/i)).toBeDefined()
    })
  })

  describe('account variant', () => {
    it('revokes other sessions, resets the form and shows the toast', async () => {
      changePassword.mockResolvedValue({ data: {}, error: null })
      render(wrap(<ChangePasswordForm variant="account" />, session(false)))

      fill('old-pw', 'new-password-1')
      submit()

      await waitFor(() => {
        expect(success).toHaveBeenCalledWith('Password updated')
      })
      expect(changePassword).toHaveBeenCalledWith({
        currentPassword: 'old-pw',
        newPassword: 'new-password-1',
        revokeOtherSessions: true,
      })
      expect(screen.getByLabelText(/current password/i)).toHaveProperty(
        'value',
        ''
      )
      expect(screen.getByLabelText(/^new password/i)).toHaveProperty(
        'value',
        ''
      )
    })

    it('refuses a new password equal to the current one', async () => {
      render(wrap(<ChangePasswordForm variant="account" />, session(false)))

      fill('same-password', 'same-password')
      submit()

      expect(
        await screen.findByText(
          'Choose a password different from your current one.'
        )
      ).toBeDefined()
      expect(changePassword).not.toHaveBeenCalled()
    })

    it('refuses a new password under 8 characters', () => {
      render(wrap(<ChangePasswordForm variant="account" />, session(false)))

      fill('old-pw', 'short')
      submit()

      expect(changePassword).not.toHaveBeenCalled()
    })

    it('shows the incorrect password message', async () => {
      changePassword.mockResolvedValue({
        data: null,
        error: { status: 400, message: 'raw', code: 'INVALID_PASSWORD' },
      })
      render(wrap(<ChangePasswordForm variant="account" />, session(false)))

      fill('bad', 'new-password-1')
      submit()

      expect(await screen.findByText('Incorrect password.')).toBeDefined()
      expect(success).not.toHaveBeenCalled()
    })
  })
})
