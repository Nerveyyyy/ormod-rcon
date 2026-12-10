import { describe, it, expect, vi, beforeEach } from 'vitest'
import { renderHook, waitFor } from '@testing-library/react'
import {
  focusManager,
  QueryClient,
  QueryClientProvider,
  useQuery,
} from '@tanstack/react-query'
import type { JSX, ReactNode } from 'react'
import { SessionNotSavedError } from '@/lib/errors'

const { signInEmail, verifyTotp, signOut, changePassword, getSession } =
  vi.hoisted(() => {
    return {
      signInEmail: vi.fn(),
      verifyTotp: vi.fn(),
      signOut: vi.fn(),
      changePassword: vi.fn(),
      getSession: vi.fn(),
    }
  })

vi.mock('@/lib/auth-client', async (importOriginal) => {
  return {
    ...(await importOriginal<typeof import('@/lib/auth-client')>()),
    authClient: {
      signIn: { email: signInEmail },
      twoFactor: { verifyTotp, verifyBackupCode: vi.fn() },
      changePassword,
      signOut,
      getSession,
    },
  }
})

import {
  sessionKey,
  sessionQueryOptions,
  useChangePassword,
  useSignIn,
  useSignOut,
  useVerifyTotp,
} from '@/features/auth/queries'

const makeWrapper = (
  client: QueryClient
): ((props: { children: ReactNode }) => JSX.Element) => {
  return ({ children }): JSX.Element => {
    return <QueryClientProvider client={client}>{children}</QueryClientProvider>
  }
}

const session = { user: { id: 'u1' }, session: { id: 's1' } }

const mockSession = (value: typeof session | null): void => {
  getSession.mockResolvedValue({ data: value, error: null })
}

describe('auth mutations', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('useSignIn returns the 2FA challenge flag', async () => {
    signInEmail.mockResolvedValue({
      data: { twoFactorRedirect: true },
      error: null,
    })
    const client = new QueryClient()
    const { result } = renderHook(
      () => {
        return useSignIn()
      },
      { wrapper: makeWrapper(client) }
    )

    result.current.mutate({ email: 'a@b.co', password: 'pw' })

    await waitFor(() => {
      expect(result.current.data).toEqual({ twoFactorRedirect: true })
    })
  })

  it('useSignIn fetches the session into an empty cache without 2FA', async () => {
    signInEmail.mockResolvedValue({ data: {}, error: null })
    mockSession(session)
    const client = new QueryClient()
    const { result } = renderHook(
      () => {
        return useSignIn()
      },
      { wrapper: makeWrapper(client) }
    )

    result.current.mutate({ email: 'a@b.co', password: 'pw' })

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(client.getQueryData(sessionKey)).toEqual(session)
  })

  it('useSignIn fails with SessionNotSavedError when there is no session', async () => {
    signInEmail.mockResolvedValue({ data: {}, error: null })
    mockSession(null)
    const client = new QueryClient()
    const { result } = renderHook(
      () => {
        return useSignIn()
      },
      { wrapper: makeWrapper(client) }
    )

    result.current.mutate({ email: 'a@b.co', password: 'pw' })

    await waitFor(() => {
      expect(result.current.error).toBeInstanceOf(SessionNotSavedError)
    })
  })

  it('useSignIn succeeds when a session exists', async () => {
    signInEmail.mockResolvedValue({ data: {}, error: null })
    mockSession(session)
    const client = new QueryClient()
    const { result } = renderHook(
      () => {
        return useSignIn()
      },
      { wrapper: makeWrapper(client) }
    )

    result.current.mutate({ email: 'a@b.co', password: 'pw' })

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
  })

  it('useVerifyTotp fails with SessionNotSavedError when there is no session', async () => {
    verifyTotp.mockResolvedValue({ data: { token: 't' }, error: null })
    mockSession(null)
    const client = new QueryClient()
    const { result } = renderHook(
      () => {
        return useVerifyTotp()
      },
      { wrapper: makeWrapper(client) }
    )

    result.current.mutate({ code: '123456', trustDevice: false })

    await waitFor(() => {
      expect(result.current.error).toBeInstanceOf(SessionNotSavedError)
    })
  })

  it('useSignIn does not refetch the session on a 2FA challenge', async () => {
    signInEmail.mockResolvedValue({
      data: { twoFactorRedirect: true },
      error: null,
    })
    mockSession(session)
    const client = new QueryClient()
    const { result } = renderHook(
      () => {
        return useSignIn()
      },
      { wrapper: makeWrapper(client) }
    )

    result.current.mutate({ email: 'a@b.co', password: 'pw' })

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(getSession).not.toHaveBeenCalled()
    expect(client.getQueryData(sessionKey)).toBeUndefined()
  })

  it('useSignIn throws ApiError on an auth error', async () => {
    signInEmail.mockResolvedValue({
      data: null,
      error: { status: 401, code: 'INVALID', message: 'bad creds' },
    })
    const client = new QueryClient()
    const { result } = renderHook(
      () => {
        return useSignIn()
      },
      { wrapper: makeWrapper(client) }
    )

    result.current.mutate({ email: 'a@b.co', password: 'pw' })

    await waitFor(() => {
      expect(result.current.error).toMatchObject({
        name: 'ApiError',
        statusCode: 401,
        message: 'bad creds',
      })
    })
  })

  it('useVerifyTotp fetches the session on success', async () => {
    verifyTotp.mockResolvedValue({ data: { token: 't' }, error: null })
    mockSession(session)
    const client = new QueryClient()
    const { result } = renderHook(
      () => {
        return useVerifyTotp()
      },
      { wrapper: makeWrapper(client) }
    )

    result.current.mutate({ code: '123456', trustDevice: true })

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(client.getQueryData(sessionKey)).toEqual(session)
    expect(verifyTotp).toHaveBeenCalledWith({
      code: '123456',
      trustDevice: true,
    })
  })

  it('useSignOut treats a 401 as success', async () => {
    signOut.mockResolvedValue({
      data: null,
      error: { status: 401, message: 'no session' },
    })
    const client = new QueryClient()
    const { result } = renderHook(
      () => {
        return useSignOut()
      },
      { wrapper: makeWrapper(client) }
    )

    result.current.mutate()

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
  })

  it('useSignOut surfaces other errors', async () => {
    signOut.mockResolvedValue({
      data: null,
      error: { status: 500, message: 'boom' },
    })
    const client = new QueryClient()
    const { result } = renderHook(
      () => {
        return useSignOut()
      },
      { wrapper: makeWrapper(client) }
    )

    result.current.mutate()

    await waitFor(() => {
      expect(result.current.isError).toBe(true)
    })
  })

  it('useChangePassword revokes other sessions', async () => {
    changePassword.mockResolvedValue({ data: { token: 't' }, error: null })
    const client = new QueryClient()
    const { result } = renderHook(
      () => {
        return useChangePassword()
      },
      { wrapper: makeWrapper(client) }
    )

    result.current.mutate({ currentPassword: 'old', newPassword: 'new' })

    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    expect(changePassword).toHaveBeenCalledWith({
      currentPassword: 'old',
      newPassword: 'new',
      revokeOtherSessions: true,
    })
  })
})

describe('sessionQueryOptions', () => {
  it('keys on the session', () => {
    expect(sessionQueryOptions.queryKey).toEqual(sessionKey)
  })

  it('does not refetch on window focus', async () => {
    vi.clearAllMocks()
    mockSession(session)
    const client = new QueryClient()
    const { result } = renderHook(
      () => {
        return useQuery(sessionQueryOptions)
      },
      { wrapper: makeWrapper(client) }
    )
    await waitFor(() => {
      expect(result.current.isSuccess).toBe(true)
    })
    focusManager.setFocused(false)
    focusManager.setFocused(true)
    expect(getSession).toHaveBeenCalledTimes(1)
    focusManager.setFocused(undefined)
  })
})
