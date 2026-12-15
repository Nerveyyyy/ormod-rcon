import { setTimeout as sleep } from 'node:timers/promises'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest'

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

import { InviteDialog } from '@/features/members/invite-form'
import { allServersQueryOptions } from '@/features/servers/queries'

beforeAll(() => {
  // jsdom has no modal dialogs
  HTMLDialogElement.prototype.showModal = function showModal(): void {
    this.open = true
  }
  HTMLDialogElement.prototype.close = function close(): void {
    this.open = false
  }
})

const SERVERS = [
  { id: 's1', name: 'Alpha', role: 'manager', status: { state: 'online' } },
  { id: 's2', name: 'Bravo', role: 'manager', status: { state: 'online' } },
]

const renderDialog = (servers = SERVERS): void => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false, staleTime: Infinity } },
  })
  client.setQueryData(allServersQueryOptions.queryKey, servers as never)
  render(
    <QueryClientProvider client={client}>
      <InviteDialog open onClose={vi.fn()} />
    </QueryClientProvider>
  )
}

const submit = (): void => {
  fireEvent.change(screen.getByLabelText('Email'), {
    target: { value: 'new@b.co' },
  })
  fireEvent.click(screen.getByRole('button', { name: /create invite link/i }))
}

const invited = (body: Record<string, unknown>): Promise<void> => {
  return waitFor(() => {
    expect(inviteMember).toHaveBeenCalledWith({ email: 'new@b.co', ...body })
  })
}

describe('InviteDialog', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    getActiveMemberRole.mockResolvedValue({
      data: { role: 'owner' },
      error: null,
    })
    inviteMember.mockResolvedValue({
      data: {
        id: 'inv1',
        email: 'new@b.co',
        expiresAt: new Date(Date.now() + 86_400_000).toISOString(),
      },
      error: null,
    })
  })

  it('offers the admin role to an owner', async () => {
    renderDialog()
    const select = (await screen.findByLabelText(
      'Community role'
    )) as HTMLSelectElement
    expect(
      Array.from(select.options).map((option) => {
        return option.value
      })
    ).toEqual(['member', 'admin'])
  })

  it('does not offer the admin role to an admin', async () => {
    getActiveMemberRole.mockResolvedValue({
      data: { role: 'admin' },
      error: null,
    })
    renderDialog()
    await waitFor(() => {
      expect(getActiveMemberRole).toHaveBeenCalled()
    })
    await sleep(50)
    expect(screen.queryByLabelText('Community role')).toBeNull()
  })

  it('invites an admin with no server roles and shows the link', async () => {
    renderDialog()
    fireEvent.change(await screen.findByLabelText('Community role'), {
      target: { value: 'admin' },
    })
    submit()
    await invited({ role: 'admin', serverRoles: [] })
    expect(
      await screen.findByText(`${window.location.origin}/invite/inv1`)
    ).toBeTruthy()
  })

  it('defaults to a member with no servers', async () => {
    renderDialog()
    submit()
    await invited({ role: 'member', serverRoles: [] })
  })

  it('sends one grant for every server', async () => {
    renderDialog()
    fireEvent.click(screen.getByRole('radio', { name: /every server/i }))
    fireEvent.change(screen.getByLabelText('Every server'), {
      target: { value: 'moderator' },
    })
    submit()
    await invited({
      role: 'member',
      serverRoles: [{ serverId: null, role: 'moderator' }],
    })
  })

  it('sends a role per chosen server', async () => {
    renderDialog()
    fireEvent.click(screen.getByRole('radio', { name: /chosen servers/i }))
    fireEvent.change(screen.getByLabelText('Role on Bravo'), {
      target: { value: 'viewer' },
    })
    submit()
    await invited({
      role: 'member',
      serverRoles: [{ serverId: 's2', role: 'viewer' }],
    })
  })

  it('asks only for the role on a single server', async () => {
    renderDialog([
      { id: 's1', name: 'Alpha', role: 'manager', status: { state: 'online' } },
    ])
    expect(screen.queryByRole('radio')).toBeNull()
    fireEvent.change(screen.getByLabelText('Role on Alpha'), {
      target: { value: 'moderator' },
    })
    submit()
    await invited({
      role: 'member',
      serverRoles: [{ serverId: 's1', role: 'moderator' }],
    })
  })
})
