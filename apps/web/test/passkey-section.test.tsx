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

  it('removes only after confirmation', async () => {
    deletePasskey.mockResolvedValue({ data: {}, error: null })
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(false)
    renderSection()

    const remove = await screen.findByRole('button', { name: /^remove$/i })
    fireEvent.click(remove)
    expect(confirm).toHaveBeenCalledWith(
      "Remove this passkey? You can't sign in with it any more."
    )
    expect(deletePasskey).not.toHaveBeenCalled()

    confirm.mockReturnValue(true)
    fireEvent.click(remove)
    await waitFor(() => {
      expect(deletePasskey).toHaveBeenCalledWith({ id: 'p1' })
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
