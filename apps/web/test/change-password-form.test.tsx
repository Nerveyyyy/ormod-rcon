import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { JSX, ReactNode } from 'react'

const { changePassword, changeEmail } = vi.hoisted(() => {
  return { changePassword: vi.fn(), changeEmail: vi.fn() }
})

vi.mock('@/lib/auth-client', async (importOriginal) => {
  return {
    ...(await importOriginal<typeof import('@/lib/auth-client')>()),
    authClient: { changePassword, changeEmail },
  }
})

import { ChangePasswordForm } from '@/features/auth/change-password-form'
import { sessionKey } from '@/features/auth/queries'

const wrap = (node: ReactNode): JSX.Element => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  client.setQueryData(sessionKey, {
    user: { id: 'u1', email: 'admin@ormod.local', mustChangePassword: true },
    session: { id: 's1' },
  })
  return <QueryClientProvider client={client}>{node}</QueryClientProvider>
}

describe('ChangePasswordForm', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('focuses the current password input on mount', () => {
    render(wrap(<ChangePasswordForm onComplete={vi.fn()} />))

    expect(document.activeElement).toBe(
      screen.getByLabelText(/current password/i)
    )
  })

  it('submits current and new password then completes', async () => {
    changePassword.mockResolvedValue({ data: {}, error: null })
    const onComplete = vi.fn()
    render(wrap(<ChangePasswordForm onComplete={onComplete} />))

    fireEvent.change(screen.getByLabelText(/current password/i), {
      target: { value: 'old-pw' },
    })
    fireEvent.change(screen.getByLabelText(/^new password/i), {
      target: { value: 'new-pw-123' },
    })
    fireEvent.click(screen.getByRole('button', { name: /update password/i }))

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
    render(wrap(<ChangePasswordForm onComplete={onComplete} />))

    expect(screen.queryByLabelText(/^email/i)).toBeNull()
    fireEvent.change(screen.getByLabelText(/current password/i), {
      target: { value: 'old-pw' },
    })
    fireEvent.change(screen.getByLabelText(/^new password/i), {
      target: { value: 'new-pw-123' },
    })
    fireEvent.click(screen.getByRole('button', { name: /update password/i }))

    await waitFor(() => {
      expect(onComplete).toHaveBeenCalledOnce()
    })
    expect(changeEmail).not.toHaveBeenCalled()
  })

  it('refuses a new password equal to the current one', async () => {
    render(wrap(<ChangePasswordForm onComplete={vi.fn()} />))

    fireEvent.change(screen.getByLabelText(/current password/i), {
      target: { value: 'same-pw-123' },
    })
    fireEvent.change(screen.getByLabelText(/^new password/i), {
      target: { value: 'same-pw-123' },
    })
    fireEvent.click(screen.getByRole('button', { name: /update password/i }))

    expect(await screen.findByText(/different from your current/i)).toBeTruthy()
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
    render(wrap(<ChangePasswordForm onComplete={vi.fn()} />))

    fireEvent.change(screen.getByLabelText(/current password/i), {
      target: { value: 'old-pw' },
    })
    fireEvent.change(screen.getByLabelText(/^new password/i), {
      target: { value: 'x' },
    })
    fireEvent.click(screen.getByRole('button', { name: /update password/i }))

    expect(await screen.findByText(/password is too short/i)).toBeDefined()
  })
})
