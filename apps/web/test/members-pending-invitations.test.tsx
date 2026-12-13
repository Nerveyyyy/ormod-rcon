import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const { listInvitations, cancelInvitation } = vi.hoisted(() => {
  return { listInvitations: vi.fn(), cancelInvitation: vi.fn() }
})

vi.mock('@/lib/auth-client', async () => {
  const { mockAuthClient } = await import('./helpers/auth-client')
  return mockAuthClient({
    organization: { listInvitations, cancelInvitation },
  })
})

vi.mock('@/lib/api', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/lib/api')>()
  return {
    ...original,
    api: vi.fn(async () => {
      return { items: [{ id: 's1', name: 'Alpha' }], nextCursor: null }
    }),
  }
})

vi.mock('sonner', () => {
  return { toast: { success: vi.fn(), error: vi.fn() } }
})

import { PendingInvitations } from '@/features/members/pending-invitations'
import { wrap } from './helpers/wrap'

beforeAll(() => {
  // jsdom has no modal dialogs
  HTMLDialogElement.prototype.showModal = function showModal(): void {
    this.open = true
  }
  HTMLElement.prototype.hidePopover = vi.fn()
  HTMLDialogElement.prototype.close = function close(): void {
    this.open = false
  }
})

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
          serverRoles: [{ serverId: 's1', role: 'moderator' }],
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

  it('lists only pending, unexpired invitations with their access', async () => {
    render(wrap(<PendingInvitations />))
    expect(await screen.findByRole('cell', { name: 'a@b.co' })).toBeTruthy()
    expect(await screen.findByText('Alpha · Moderator')).toBeTruthy()
    expect(screen.queryByText('old@b.co')).toBeNull()
    expect(screen.queryByText('used@b.co')).toBeNull()
  })

  it('shows an empty state', async () => {
    listInvitations.mockResolvedValue({ data: [], error: null })
    render(wrap(<PendingInvitations />))
    expect(await screen.findByText('No pending invitations.')).toBeTruthy()
  })

  it('revokes only after a confirmation', async () => {
    cancelInvitation.mockResolvedValue({ data: {}, error: null })
    render(wrap(<PendingInvitations />))
    await screen.findByRole('cell', { name: 'a@b.co' })

    fireEvent.click(
      screen.getByRole('menuitem', { name: /revoke invite/i, hidden: true })
    )
    expect(cancelInvitation).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: /^revoke invite$/i }))
    await waitFor(() => {
      expect(cancelInvitation).toHaveBeenCalledWith({ invitationId: 'i1' })
    })
  })
})
