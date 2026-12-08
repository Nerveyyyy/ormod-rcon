import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import type { JSX } from 'react'

const { enable, verifyTotp, disable, success } = vi.hoisted(() => {
  return {
    enable: vi.fn(),
    verifyTotp: vi.fn(),
    disable: vi.fn(),
    success: vi.fn(),
  }
})

vi.mock('@/lib/auth-client', async (importOriginal) => {
  return {
    ...(await importOriginal<typeof import('@/lib/auth-client')>()),
    authClient: { twoFactor: { enable, verifyTotp, disable } },
  }
})

vi.mock('sonner', () => {
  return { toast: { success, error: vi.fn() } }
})

import { TwoFactorSection } from '@/features/account/two-factor-section'
import { sessionKey } from '@/features/auth/queries'

const user = {
  id: 'u1',
  email: 'admin@ormod.local',
  name: 'Owner',
  mustChangePassword: false,
  twoFactorEnabled: false,
}

const wrap = (overrides: Partial<typeof user> = {}): JSX.Element => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  client.setQueryData(sessionKey, {
    user: { ...user, ...overrides },
    session: { id: 's1' },
  })
  return (
    <QueryClientProvider client={client}>
      <TwoFactorSection />
    </QueryClientProvider>
  )
}

const submitPassword = (name: RegExp): void => {
  fireEvent.change(screen.getByLabelText(/password/i), {
    target: { value: 'my-pw' },
  })
  fireEvent.click(screen.getByRole('button', { name }))
}

const startSetup = async (): Promise<void> => {
  enable.mockResolvedValue({
    data: {
      method: 'totp',
      totpURI: 'otpauth://totp/ORMOD:me?secret=JBSWY3DPEHPK3PXP&issuer=ORMOD',
      backupCodes: ['aaaa-1111', 'bbbb-2222'],
    },
    error: null,
  })
  render(wrap())
  submitPassword(/^set up$/i)
  await screen.findByAltText(/qr code/i)
}

const verifyCode = (): void => {
  fireEvent.change(screen.getByLabelText(/6-digit code/i), {
    target: { value: '123456' },
  })
  fireEvent.click(screen.getByRole('button', { name: /^verify$/i }))
}

describe('TwoFactorSection', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('shows the QR code and the setup key after enabling', async () => {
    await startSetup()

    expect(enable).toHaveBeenCalledWith({ password: 'my-pw' })
    expect(screen.getByAltText(/qr code/i).getAttribute('src')).toMatch(
      /^data:image\/svg\+xml/
    )
    expect(screen.getByText('JBSWY3DPEHPK3PXP')).toBeTruthy()
  })

  it('verifies the code, then shows the backup codes once', async () => {
    verifyTotp.mockResolvedValue({ data: { token: 't' }, error: null })
    await startSetup()

    verifyCode()

    expect(await screen.findByText('aaaa-1111')).toBeTruthy()
    expect(verifyTotp).toHaveBeenCalledWith({ code: '123456' })
    expect(screen.getByText('bbbb-2222')).toBeTruthy()

    fireEvent.click(screen.getByRole('button', { name: /^done$/i }))
    expect(screen.queryByText('aaaa-1111')).toBeNull()
  })

  it('copies the backup codes', async () => {
    const writeText = vi.fn().mockResolvedValue(undefined)
    Object.defineProperty(navigator, 'clipboard', {
      value: { writeText },
      configurable: true,
    })
    verifyTotp.mockResolvedValue({ data: { token: 't' }, error: null })
    await startSetup()
    verifyCode()

    fireEvent.click(await screen.findByRole('button', { name: /^copy$/i }))

    await waitFor(() => {
      expect(writeText).toHaveBeenCalledWith('aaaa-1111\nbbbb-2222')
    })
    expect(success).toHaveBeenCalledWith('Backup codes copied')
  })

  it('turns off with the password', async () => {
    disable.mockResolvedValue({ data: { status: true }, error: null })
    render(wrap({ twoFactorEnabled: true }))

    expect(screen.getByText(/is on\./i)).toBeTruthy()
    submitPassword(/^turn off$/i)

    await waitFor(() => {
      expect(disable).toHaveBeenCalledWith({ password: 'my-pw' })
    })
  })

  it('shows the incorrect password message', async () => {
    enable.mockResolvedValue({
      data: null,
      error: { status: 400, message: 'raw', code: 'INVALID_PASSWORD' },
    })
    render(wrap())

    submitPassword(/^set up$/i)

    expect(await screen.findByText('Incorrect password.')).toBeTruthy()
  })
})
