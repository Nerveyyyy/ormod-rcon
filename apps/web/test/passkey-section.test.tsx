import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'

const { listUserPasskeys, addPasskey, deletePasskey } = vi.hoisted(() => {
  return {
    listUserPasskeys: vi.fn(),
    addPasskey: vi.fn(),
    deletePasskey: vi.fn(),
  }
})

vi.mock('@/lib/auth-client', async (importOriginal) => {
  return {
    ...(await importOriginal<typeof import('@/lib/auth-client')>()),
    authClient: { passkey: { listUserPasskeys, addPasskey, deletePasskey } },
  }
})

vi.mock('sonner', () => {
  return { toast: { success: vi.fn(), error: vi.fn() } }
})

import { PasskeySection } from '@/features/account/passkey-section'

const renderSection = (): void => {
  render(
    <QueryClientProvider
      client={
        new QueryClient({ defaultOptions: { queries: { retry: false } } })
      }
    >
      <PasskeySection />
    </QueryClientProvider>
  )
}

describe('PasskeySection', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    listUserPasskeys.mockResolvedValue({
      data: [{ id: 'p1', name: 'Laptop', createdAt: '2026-01-01' }],
      error: null,
    })
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('lists passkeys', async () => {
    renderSection()
    expect(await screen.findByText('Laptop')).toBeTruthy()
  })

  it('removes only after an inline confirmation', async () => {
    deletePasskey.mockResolvedValue({ data: {}, error: null })
    renderSection()

    fireEvent.click(await screen.findByRole('button', { name: /^remove$/i }))
    expect(deletePasskey).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: /^cancel$/i }))
    expect(screen.queryByRole('button', { name: /^confirm$/i })).toBeNull()
    expect(deletePasskey).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: /^remove$/i }))
    fireEvent.click(screen.getByRole('button', { name: /^confirm$/i }))
    await waitFor(() => {
      expect(deletePasskey).toHaveBeenCalledWith({ id: 'p1' })
    })
  })

  it('names a passkey after the date when the name is empty', async () => {
    addPasskey.mockResolvedValue({ data: {}, error: null })
    renderSection()
    await screen.findByText('Laptop')

    fireEvent.click(screen.getByRole('button', { name: /add passkey/i }))

    await waitFor(() => {
      expect(addPasskey).toHaveBeenCalledWith({
        name: `Passkey ${new Date().toLocaleDateString()}`,
      })
    })
  })

  it('adds a passkey with the entered name', async () => {
    addPasskey.mockResolvedValue({ data: {}, error: null })
    renderSection()
    await screen.findByText('Laptop')

    fireEvent.change(screen.getByLabelText(/name/i), {
      target: { value: 'Phone' },
    })
    fireEvent.click(screen.getByRole('button', { name: /add passkey/i }))

    await waitFor(() => {
      expect(addPasskey).toHaveBeenCalledWith({ name: 'Phone' })
    })
  })
})
