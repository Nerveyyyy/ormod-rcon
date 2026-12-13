import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { inviteMember } = vi.hoisted(() => {
  return { inviteMember: vi.fn() }
})

vi.mock('@/lib/auth-client', async () => {
  const { mockAuthClient } = await import('./helpers/auth-client')
  return mockAuthClient({ organization: { inviteMember } })
})

vi.mock('sonner', () => {
  return { toast: { success: vi.fn(), error: vi.fn() } }
})

import { InviteForm } from '@/features/members/invite-form'
import { wrap } from './helpers/wrap'

describe('InviteForm', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('invites with the email and role and shows the link', async () => {
    inviteMember.mockResolvedValue({ data: { id: 'inv1' }, error: null })
    render(wrap(<InviteForm />))

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'new@b.co' },
    })
    fireEvent.change(screen.getByLabelText('Role'), {
      target: { value: 'admin' },
    })
    fireEvent.click(screen.getByRole('button', { name: /create invite link/i }))

    await waitFor(() => {
      expect(inviteMember).toHaveBeenCalledWith({
        email: 'new@b.co',
        role: 'admin',
        serverRoles: [],
      })
    })
    expect(
      await screen.findByText(`${window.location.origin}/invite/inv1`)
    ).toBeTruthy()
    expect((screen.getByLabelText('Email') as HTMLInputElement).value).toBe('')
  })

  it('defaults the role to member', async () => {
    inviteMember.mockResolvedValue({ data: { id: 'inv1' }, error: null })
    render(wrap(<InviteForm />))

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'new@b.co' },
    })
    fireEvent.click(screen.getByRole('button', { name: /create invite link/i }))

    await waitFor(() => {
      expect(inviteMember).toHaveBeenCalledWith({
        email: 'new@b.co',
        role: 'member',
        serverRoles: [],
      })
    })
  })

  it('sends one grant for every server', async () => {
    inviteMember.mockResolvedValue({ data: { id: 'inv1' }, error: null })
    render(wrap(<InviteForm />))

    fireEvent.change(screen.getByLabelText('Email'), {
      target: { value: 'new@b.co' },
    })
    fireEvent.change(screen.getByLabelText('Server access'), {
      target: { value: 'all' },
    })
    fireEvent.change(screen.getByLabelText('Role on all servers'), {
      target: { value: 'moderator' },
    })
    fireEvent.click(screen.getByRole('button', { name: /create invite link/i }))

    await waitFor(() => {
      expect(inviteMember).toHaveBeenCalledWith({
        email: 'new@b.co',
        role: 'member',
        serverRoles: [{ serverId: null, role: 'moderator' }],
      })
    })
  })
})
