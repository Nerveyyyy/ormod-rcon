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

import { useCan, useServerCan } from '@/features/auth/permissions'
import { activeRoleQueryOptions } from '@/features/auth/queries'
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
