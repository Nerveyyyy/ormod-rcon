import { setTimeout as sleep } from 'node:timers/promises'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

const { listInvitations, cancelInvitation, viewOnly } = vi.hoisted(() => {
  return {
    listInvitations: vi.fn(),
    cancelInvitation: vi.fn(),
    viewOnly: { value: false },
  }
})

vi.mock('@/lib/auth-client', async () => {
  const { mockAuthClient } = await import('./helpers/auth-client')
  return mockAuthClient((original) => {
    return {
      organization: {
        checkRolePermission: original.organization.checkRolePermission,
        getActiveMemberRole: async () => {
          return { data: { role: 'admin' }, error: null }
        },
        listInvitations,
        cancelInvitation,
      },
    }
  })
})

vi.mock('@/lib/api', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/lib/api')>()
  return {
    ...original,
    api: vi.fn(async (path: string) => {
      if (path === '/api/community') return { viewOnly: viewOnly.value }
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
    viewOnly.value = false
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
      await screen.findByRole('menuitem', {
        name: /revoke invite/i,
        hidden: true,
      })
    )
    expect(cancelInvitation).not.toHaveBeenCalled()

    fireEvent.click(screen.getByRole('button', { name: /^revoke invite$/i }))
    await waitFor(() => {
      expect(cancelInvitation).toHaveBeenCalledWith({ invitationId: 'i1' })
    })
  })

  it('keeps the list and drops revoke while view-only', async () => {
    viewOnly.value = true
    render(wrap(<PendingInvitations />))
    await screen.findByRole('cell', { name: 'a@b.co' })
    await sleep(50)
    expect(
      screen.queryByRole('menuitem', { name: /revoke invite/i, hidden: true })
    ).toBeNull()
    expect(
      screen.getByRole('menuitem', { name: /copy link/i, hidden: true })
    ).toBeTruthy()
  })
})
