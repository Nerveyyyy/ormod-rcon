import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { JSX, ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getActiveMemberRole } = vi.hoisted(() => {
  return { getActiveMemberRole: vi.fn() }
})

vi.mock('@/lib/auth-client', async () => {
  const { mockAuthClient } = await import('./helpers/auth-client')
  return mockAuthClient((original) => {
    return {
      organization: {
        checkRolePermission: original.organization.checkRolePermission,
        getActiveMemberRole,
      },
    }
  })
})

import {
  canInRoute,
  roleCanInRoute,
  useCan,
  useIsOwner,
  useServerCan,
} from '@/features/auth/permissions'
import { activeRoleQueryOptions } from '@/features/auth/queries'
import { communityQueryOptions } from '@/features/community/queries'
import { allServersQueryOptions } from '@/features/servers/queries'

const makeWrapper = (): ((props: { children: ReactNode }) => JSX.Element) => {
  const client = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  return ({ children }): JSX.Element => {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>
  }
}

const actions = async (role: string): Promise<Record<string, boolean>> => {
  getActiveMemberRole.mockResolvedValue({ data: { role }, error: null })
  const { result } = renderHook(
    () => {
      return {
        loaded: useCan({ community: ['read'] }),
        read: useCan({ server: ['read'] }),
        create: useCan({ server: ['create'] }),
        update: useCan({ server: ['update'] }),
        delete: useCan({ server: ['delete'] }),
      }
    },
    { wrapper: makeWrapper() }
  )
  await waitFor(() => {
    return expect(result.current.loaded).toBe(true)
  })
  const { loaded: _, ...can } = result.current
  return can
}

describe('useCan', () => {
  beforeEach(() => {
    getActiveMemberRole.mockReset()
  })

  it('lets an owner do everything', async () => {
    expect(await actions('owner')).toEqual({
      read: true,
      create: true,
      update: true,
      delete: true,
    })
  })

  it('lets an admin read and update only', async () => {
    expect(await actions('admin')).toEqual({
      read: true,
      create: false,
      update: true,
      delete: false,
    })
  })

  it('leaves a member server access to server roles', async () => {
    expect(await actions('member')).toEqual({
      read: false,
      create: false,
      update: false,
      delete: false,
    })
  })

  it('denies everything until the role loads', () => {
    getActiveMemberRole.mockReturnValue(new Promise(() => {}))
    const { result } = renderHook(
      () => {
        return useCan({ server: ['read'] })
      },
      {
        wrapper: makeWrapper(),
      }
    )
    expect(result.current).toBe(false)
  })
})

describe('useServerCan', () => {
  const check = (role: string, serverRole: string | null) => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: Infinity } },
    })
    client.setQueryData(activeRoleQueryOptions.queryKey, { role } as never)
    client.setQueryData(
      allServersQueryOptions.queryKey,
      (serverRole ? [{ id: 's1', role: serverRole }] : []) as never
    )
    const { result } = renderHook(
      () => {
        return {
          read: useServerCan('s1', { server: ['read'] }),
          operate: useServerCan('s1', { server: ['operate'] }),
          manage: useServerCan('s1', { server: ['manage'] }),
        }
      },
      {
        wrapper: ({ children }): JSX.Element => {
          return (
            <QueryClientProvider client={client}>
              {children}
            </QueryClientProvider>
          )
        },
      }
    )
    return result.current
  }

  it.each([
    ['owner', 'manager', [true, true, true]],
    ['admin', 'manager', [true, true, true]],
    ['member', 'viewer', [true, false, false]],
    ['member', 'moderator', [true, true, false]],
    ['member', 'manager', [true, true, true]],
    ['member', null, [false, false, false]],
  ] as const)('%s with %s on the server', (role, serverRole, expected) => {
    const { read, operate, manage } = check(role, serverRole)
    expect([read, operate, manage]).toEqual(expected)
  })
})

describe('view-only', () => {
  const setup = (role: string, viewOnly: boolean) => {
    const client = new QueryClient({
      defaultOptions: { queries: { retry: false, staleTime: Infinity } },
    })
    client.setQueryData(activeRoleQueryOptions.queryKey, { role } as never)
    client.setQueryData(allServersQueryOptions.queryKey, [
      { id: 's1', role: 'manager' },
    ] as never)
    client.setQueryData(communityQueryOptions.queryKey, { viewOnly } as never)
    const { result } = renderHook(
      () => {
        return {
          read: useCan({ ban: ['read'] }),
          invite: useCan({ invitation: ['create'] }),
          owner: useIsOwner(),
          serverRead: useServerCan('s1', { server: ['read'] }),
          serverManage: useServerCan('s1', { server: ['manage'] }),
        }
      },
      {
        wrapper: ({ children }): JSX.Element => {
          return (
            <QueryClientProvider client={client}>
              {children}
            </QueryClientProvider>
          )
        },
      }
    )
    return { client, can: result.current }
  }

  it('keeps every read and drops every change, the owner included', () => {
    expect(setup('owner', false).can).toEqual({
      read: true,
      invite: true,
      owner: true,
      serverRead: true,
      serverManage: true,
    })
    expect(setup('owner', true).can).toEqual({
      read: true,
      invite: false,
      owner: false,
      serverRead: true,
      serverManage: false,
    })
  })

  it('drops a server role to reading', () => {
    expect(setup('member', true).can).toMatchObject({
      serverRead: true,
      serverManage: false,
    })
  })

  it('opens a page by role and refuses a page that only writes', async () => {
    const { client } = setup('owner', true)
    expect(await roleCanInRoute(client, { invitation: ['create'] })).toBe(true)
    expect(await canInRoute(client, { server: ['create'] })).toBe(false)
    expect(await canInRoute(client, { ban: ['read'] })).toBe(true)
    const { client: full } = setup('owner', false)
    expect(await canInRoute(full, { server: ['create'] })).toBe(true)
  })
})
