import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'

const { signInEmail, signInPasskey } = vi.hoisted(() => {
  return { signInEmail: vi.fn(), signInPasskey: vi.fn() }
})

vi.mock('@/lib/auth-client', async () => {
  const { mockAuthClient } = await import('./helpers/auth-client')
  return mockAuthClient({
    signIn: { email: signInEmail, passkey: signInPasskey },
    twoFactor: { verifyTotp: vi.fn(), verifyBackupCode: vi.fn() },
  })
})

import { SignInForm } from '@/features/auth/sign-in-form'
import { wrap } from './helpers/wrap'

describe('SignInForm', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  const fill = (): void => {
    fireEvent.change(screen.getByPlaceholderText(/email/i), {
      target: { value: 'a@b.co' },
    })
    fireEvent.change(screen.getByPlaceholderText(/password/i), {
      target: { value: 'pw' },
    })
  }

  it('calls onTwoFactorRequired when sign-in returns a 2FA challenge', async () => {
    signInEmail.mockResolvedValue({
      data: { twoFactorRedirect: true, passkey: true, trustDevice: false },
      error: null,
    })
    const onTwoFactorRequired = vi.fn()
    const onComplete = vi.fn()
    render(
      wrap(
        <SignInForm
          onTwoFactorRequired={onTwoFactorRequired}
          onPasskeyRequired={vi.fn()}
          onComplete={onComplete}
        />
      )
    )
    fill()
    fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }))

    await waitFor(() => {
      expect(onTwoFactorRequired).toHaveBeenCalledWith({
        passkey: true,
        trustDevice: false,
      })
    })
    expect(onComplete).not.toHaveBeenCalled()
  })

  it('calls onComplete when no 2FA is required', async () => {
    signInEmail.mockResolvedValue({ data: {}, error: null })
    const onComplete = vi.fn()
    render(
      wrap(
        <SignInForm
          onTwoFactorRequired={vi.fn()}
          onPasskeyRequired={vi.fn()}
          onComplete={onComplete}
        />
      )
    )
    fill()
    fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }))

    await waitFor(() => {
      expect(onComplete).toHaveBeenCalledOnce()
    })
  })

  it('shows an inline error message on failure', async () => {
    signInEmail.mockResolvedValue({
      data: null,
      error: {
        status: 401,
        message: 'raw server text',
        code: 'INVALID_EMAIL_OR_PASSWORD',
      },
    })
    render(
      wrap(
        <SignInForm
          onTwoFactorRequired={vi.fn()}
          onPasskeyRequired={vi.fn()}
          onComplete={vi.fn()}
        />
      )
    )
    fill()
    fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }))

    expect(await screen.findByText(/invalid email or password/i)).toBeDefined()
  })

  it('signs in with a passkey without a password', async () => {
    signInPasskey.mockResolvedValue({ data: {}, error: null })
    const onComplete = vi.fn()
    render(
      wrap(
        <SignInForm
          onTwoFactorRequired={vi.fn()}
          onPasskeyRequired={vi.fn()}
          onComplete={onComplete}
        />
      )
    )
    fireEvent.click(screen.getByRole('button', { name: /passkey/i }))

    await waitFor(() => {
      expect(onComplete).toHaveBeenCalledOnce()
    })
    expect(signInEmail).not.toHaveBeenCalled()
  })

  describe('with a turnstile site key', () => {
    beforeEach(() => {
      const meta = document.createElement('meta')
      meta.name = 'turnstile-site-key'
      meta.content = 'site-key'
      document.head.append(meta)
    })

    afterEach(() => {
      document.querySelector('meta[name="turnstile-site-key"]')?.remove()
    })

    it('renders the widget and holds the submit button back', () => {
      render(
        wrap(
          <SignInForm
            onTwoFactorRequired={vi.fn()}
            onPasskeyRequired={vi.fn()}
            onComplete={vi.fn()}
          />
        )
      )
      expect(screen.getByTestId('turnstile')).toBeDefined()
      const submit = screen.getByRole('button', { name: /^sign in$/i })
      expect((submit as HTMLButtonElement).disabled).toBe(true)
    })
  })

  it('renders no widget without the meta tag', () => {
    render(
      wrap(
        <SignInForm
          onTwoFactorRequired={vi.fn()}
          onPasskeyRequired={vi.fn()}
          onComplete={vi.fn()}
        />
      )
    )
    expect(screen.queryByTestId('turnstile')).toBeNull()
  })
})
