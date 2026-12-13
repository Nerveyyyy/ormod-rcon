import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { renderHook, waitFor } from '@testing-library/react'
import type { JSX, ReactNode } from 'react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getActiveMemberRole } = vi.hoisted(() => {
  return { getActiveMemberRole: vi.fn() }
})

vi.mock('@/lib/auth-client', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/lib/auth-client')>()
  return {
    ...original,
    authClient: {
      organization: {
        checkRolePermission:
          original.authClient.organization.checkRolePermission,
        getActiveMemberRole,
      },
    },
  }
})

import { useCan } from '@/features/auth/permissions'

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
        read: useCan({ server: ['read'] }),
        create: useCan({ server: ['create'] }),
        update: useCan({ server: ['update'] }),
        delete: useCan({ server: ['delete'] }),
      }
    },
    { wrapper: makeWrapper() }
  )
  await waitFor(() => {
    return expect(result.current.read).toBe(true)
  })
  return result.current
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

  it('lets a member read only', async () => {
    expect(await actions('member')).toEqual({
      read: true,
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
