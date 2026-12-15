import { render, screen, waitFor, within } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { community } = vi.hoisted(() => {
  return { community: { requireSecondFactor: false, viewOnly: false } }
})

vi.mock('@/lib/auth-client', async () => {
  const { mockAuthClient } = await import('./helpers/auth-client')
  const member = (id: string, role: string) => {
    return {
      id,
      role,
      userId: `u-${id}`,
      createdAt: '2026-01-01T00:00:00.000Z',
      user: { name: id, email: `${id}@b.co` },
    }
  }
  return mockAuthClient((original) => {
    return {
      getSession: async () => {
        return { data: null, error: null }
      },
      organization: {
        checkRolePermission: original.organization.checkRolePermission,
        getActiveMemberRole: async () => {
          return { data: { role: 'owner' }, error: null }
        },
        listMembers: async () => {
          return {
            data: {
              members: [
                member('both', 'owner'),
                member('code', 'admin'),
                member('key', 'member'),
                member('bare', 'member'),
              ],
            },
            error: null,
          }
        },
      },
    }
  })
})

vi.mock('@/lib/api', async (importOriginal) => {
  return {
    ...(await importOriginal<typeof import('@/lib/api')>()),
    api: async (path: string): Promise<unknown> => {
      if (path === '/api/community') return { ...community }
      if (path === '/api/members/second-factors') {
        return {
          items: [
            { memberId: 'both', twoFactor: true, passkey: true },
            { memberId: 'code', twoFactor: true, passkey: false },
            { memberId: 'key', twoFactor: false, passkey: true },
            { memberId: 'bare', twoFactor: false, passkey: false },
          ],
        }
      }
      return { items: [], nextCursor: null }
    },
  }
})

import { MembersTable } from '@/features/members/members-table'
import { wrap } from './helpers/wrap'

const rowOf = async (email: string): Promise<HTMLElement> => {
  const row = (await screen.findByText(email)).closest('tr')
  if (!row) throw new Error('no row')
  return row
}

describe('MembersTable', () => {
  beforeEach(() => {
    community.requireSecondFactor = false
    community.viewOnly = false
  })

  it('names the second step of every member', async () => {
    render(wrap(<MembersTable />))
    for (const [email, label] of [
      ['both@b.co', '2FA, passkey'],
      ['code@b.co', '2FA'],
      ['key@b.co', 'Passkey'],
      ['bare@b.co', 'None'],
    ] as const) {
      const row = await rowOf(email)
      expect(await within(row).findByText(label)).toBeTruthy()
    }
    expect(screen.queryByText('View only')).toBeNull()
    expect(
      (await screen.findAllByRole('button', { name: /actions/i })).length
    ).toBeGreaterThan(0)
  })

  it('tags only the member without one while it is required', async () => {
    community.requireSecondFactor = true
    render(wrap(<MembersTable />))
    expect(
      await within(await rowOf('bare@b.co')).findByText('View only')
    ).toBeTruthy()
    expect(screen.getAllByText('View only')).toHaveLength(1)
  })

  it('has no row actions for a view-only caller', async () => {
    community.viewOnly = true
    render(wrap(<MembersTable />))
    await rowOf('bare@b.co')
    await waitFor(() => {
      expect(screen.queryByRole('button', { name: /actions/i })).toBeNull()
    })
  })
})
