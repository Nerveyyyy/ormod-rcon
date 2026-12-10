import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { JSX } from 'react'

const { changePassword, success } = vi.hoisted(() => {
  return { changePassword: vi.fn(), success: vi.fn() }
})

vi.mock('@/lib/auth-client', async (importOriginal) => {
  return {
    ...(await importOriginal<typeof import('@/lib/auth-client')>()),
    authClient: { changePassword },
  }
})

vi.mock('sonner', () => {
  return { toast: { success } }
})

import { PasswordSection } from '@/features/account/password-section'
import { sessionKey } from '@/features/auth/queries'

const wrap = (): JSX.Element => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  client.setQueryData(sessionKey, {
    user: { id: 'u1', email: 'admin@ormod.local', mustChangePassword: false },
    session: { id: 's1' },
  })
  return (
    <QueryClientProvider client={client}>
      <PasswordSection />
    </QueryClientProvider>
  )
}

const fill = (current: string, next: string): void => {
  fireEvent.change(screen.getByLabelText(/current password/i), {
    target: { value: current },
  })
  fireEvent.change(screen.getByLabelText(/new password/i), {
    target: { value: next },
  })
}

describe('PasswordSection', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('revokes other sessions, resets the form and shows the toast', async () => {
    changePassword.mockResolvedValue({ data: {}, error: null })
    render(wrap())

    fill('old-pw', 'new-password-1')
    fireEvent.click(screen.getByRole('button', { name: /update password/i }))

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
    expect(screen.getByLabelText(/new password/i)).toHaveProperty('value', '')
  })

  it('refuses a new password equal to the current one', async () => {
    render(wrap())

    fill('same-password', 'same-password')
    fireEvent.click(screen.getByRole('button', { name: /update password/i }))

    expect(
      await screen.findByText(
        'The new password must differ from the current one.'
      )
    ).toBeDefined()
    expect(changePassword).not.toHaveBeenCalled()
  })

  it('refuses a new password under 8 characters', () => {
    render(wrap())

    fill('old-pw', 'short')
    fireEvent.click(screen.getByRole('button', { name: /update password/i }))

    expect(changePassword).not.toHaveBeenCalled()
  })

  it('shows the incorrect password message', async () => {
    changePassword.mockResolvedValue({
      data: null,
      error: { status: 400, message: 'raw', code: 'INVALID_PASSWORD' },
    })
    render(wrap())

    fill('bad', 'new-password-1')
    fireEvent.click(screen.getByRole('button', { name: /update password/i }))

    expect(await screen.findByText('Incorrect password.')).toBeDefined()
    expect(success).not.toHaveBeenCalled()
  })
})
