import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { listInvitations, cancelInvitation } = vi.hoisted(() => {
  return { listInvitations: vi.fn(), cancelInvitation: vi.fn() }
})

vi.mock('@/lib/auth-client', async () => {
  const { mockAuthClient } = await import('./helpers/auth-client')
  return mockAuthClient({
    organization: { listInvitations, cancelInvitation },
  })
})

vi.mock('sonner', () => {
  return { toast: { success: vi.fn(), error: vi.fn() } }
})

import { PendingInvitations } from '@/features/members/pending-invitations'
import { wrap } from './helpers/wrap'

const future = new Date(Date.now() + 86_400_000).toISOString()
const past = new Date(Date.now() - 86_400_000).toISOString()

describe('PendingInvitations', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    listInvitations.mockResolvedValue({
      data: [
        {
          id: 'i1',
          email: 'a@b.co',
          role: 'member',
          status: 'pending',
          expiresAt: future,
        },
        {
          id: 'i2',
          email: 'old@b.co',
          role: 'member',
          status: 'pending',
          expiresAt: past,
        },
        {
          id: 'i3',
          email: 'used@b.co',
          role: 'admin',
          status: 'accepted',
          expiresAt: future,
        },
      ],
      error: null,
    })
  })

  it('lists only pending, unexpired invitations', async () => {
    render(wrap(<PendingInvitations />))
    expect(await screen.findByText('a@b.co')).toBeTruthy()
    expect(screen.queryByText('old@b.co')).toBeNull()
    expect(screen.queryByText('used@b.co')).toBeNull()
  })

  it('shows an empty state', async () => {
    listInvitations.mockResolvedValue({ data: [], error: null })
    render(wrap(<PendingInvitations />))
    expect(await screen.findByText('No pending invitations.')).toBeTruthy()
  })

  it('cancels only after an inline confirmation', async () => {
    cancelInvitation.mockResolvedValue({ data: {}, error: null })
    render(wrap(<PendingInvitations />))

    fireEvent.click(
      await screen.findByRole('button', { name: /cancel invite/i })
    )
    expect(cancelInvitation).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: /^keep$/i }))
    expect(cancelInvitation).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: /cancel invite/i }))
    fireEvent.click(screen.getByRole('button', { name: /^confirm$/i }))
    await waitFor(() => {
      expect(cancelInvitation).toHaveBeenCalledWith({ invitationId: 'i1' })
    })
  })
})
