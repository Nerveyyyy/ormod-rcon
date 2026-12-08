import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { JSX } from 'react'

const { changeEmail, success } = vi.hoisted(() => {
  return { changeEmail: vi.fn(), success: vi.fn() }
})

vi.mock('@/lib/auth-client', async (importOriginal) => {
  return {
    ...(await importOriginal<typeof import('@/lib/auth-client')>()),
    authClient: { changeEmail },
  }
})

vi.mock('sonner', () => {
  return { toast: { success } }
})

import { EmailSection } from '@/features/account/email-section'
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
      <EmailSection />
    </QueryClientProvider>
  )
}

const fill = (email: string, password: string): void => {
  fireEvent.change(screen.getByLabelText(/new email/i), {
    target: { value: email },
  })
  fireEvent.change(screen.getByLabelText(/current password/i), {
    target: { value: password },
  })
}

describe('EmailSection', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('sends the password in the request body and resets on success', async () => {
    changeEmail.mockResolvedValue({ data: {}, error: null })
    render(wrap())

    fill('me@example.com', 'my-pw')
    fireEvent.click(screen.getByRole('button', { name: /change email/i }))

    await waitFor(() => {
      expect(success).toHaveBeenCalledWith('Email changed')
    })
    expect(changeEmail).toHaveBeenCalledWith(
      { newEmail: 'me@example.com' },
      { body: { password: 'my-pw' } }
    )
    expect(screen.getByLabelText(/new email/i)).toHaveProperty('value', '')
  })

  it('shows the incorrect password message', async () => {
    changeEmail.mockResolvedValue({
      data: null,
      error: { status: 400, message: 'raw', code: 'INVALID_PASSWORD' },
    })
    render(wrap())

    fill('me@example.com', 'bad')
    fireEvent.click(screen.getByRole('button', { name: /change email/i }))

    expect(await screen.findByText('Incorrect password.')).toBeDefined()
  })

  it('shows the email in use message on a 409', async () => {
    changeEmail.mockResolvedValue({
      data: null,
      error: { status: 409, message: 'raw', code: 'EMAIL_IN_USE' },
    })
    render(wrap())

    fill('taken@example.com', 'my-pw')
    fireEvent.click(screen.getByRole('button', { name: /change email/i }))

    expect(
      await screen.findByText('An account with this email already exists.')
    ).toBeDefined()
  })

  it('disables submit when the new email matches the current one', () => {
    render(wrap())

    const button = screen.getByRole('button', { name: /change email/i })
    expect(button).toHaveProperty('disabled', true)

    fill(' Admin@Ormod.local ', 'my-pw')
    expect(button).toHaveProperty('disabled', true)

    fill('other@example.com', 'my-pw')
    expect(button).toHaveProperty('disabled', false)
  })
})
