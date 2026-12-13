import { setTimeout as sleep } from 'node:timers/promises'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { inviteMember, getActiveMemberRole } = vi.hoisted(() => {
  return { inviteMember: vi.fn(), getActiveMemberRole: vi.fn() }
})

vi.mock('@/lib/auth-client', async () => {
  const { mockAuthClient } = await import('./helpers/auth-client')
  return mockAuthClient((original) => {
    return {
      organization: {
        checkRolePermission: original.organization.checkRolePermission,
        getActiveMemberRole,
        inviteMember,
      },
    }
  })
})

vi.mock('sonner', () => {
  return { toast: { success: vi.fn(), error: vi.fn() } }
})

import { InviteForm } from '@/features/members/invite-form'
import { wrap } from './helpers/wrap'

describe('InviteForm', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getActiveMemberRole.mockResolvedValue({
      data: { role: 'owner' },
      error: null,
    })
  })

  const roleOptions = (): string[] => {
    const select = screen.getByLabelText('Role') as HTMLSelectElement
    return Array.from(select.options).map((option) => {
      return option.value
    })
  }

  it('offers the admin role to an owner', async () => {
    render(wrap(<InviteForm />))
    await waitFor(() => {
      expect(roleOptions()).toEqual(['member', 'admin'])
    })
  })

  it('does not offer the admin role to an admin', async () => {
    getActiveMemberRole.mockResolvedValue({
      data: { role: 'admin' },
      error: null,
    })
    render(wrap(<InviteForm />))
    await waitFor(() => {
      expect(getActiveMemberRole).toHaveBeenCalled()
    })
    await sleep(50)
    expect(roleOptions()).toEqual(['member'])
  })

  it('invites with the email and role and shows the link', async () => {
    inviteMember.mockResolvedValue({ data: { id: 'inv1' }, error: null })
    render(wrap(<InviteForm />))
    await waitFor(() => {
      expect(roleOptions()).toContain('admin')
    })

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
