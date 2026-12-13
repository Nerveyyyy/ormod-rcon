import { QueryClient } from '@tanstack/react-query'
import { isRedirect } from '@tanstack/react-router'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const { getSession } = vi.hoisted(() => {
  return { getSession: vi.fn() }
})

vi.mock('@/lib/auth-client', async (importOriginal) => {
  return {
    ...(await importOriginal<typeof import('@/lib/auth-client')>()),
    authClient: { getSession },
  }
})

import { redirectIfSignedIn, requireSession } from '@/features/auth/guards'
import { sessionKey } from '@/features/auth/queries'
import { ApiError } from '@/lib/api'

beforeEach(() => {
  getSession.mockReset()
})

const makeClient = (): QueryClient => {
  return new QueryClient({ defaultOptions: { queries: { retry: false } } })
}

const sessionOf = (mustChangePassword: boolean): unknown => {
  return { user: { id: 'u1', mustChangePassword }, session: { id: 's1' } }
}

const seeded = (mustChangePassword: boolean): QueryClient => {
  const queryClient = makeClient()
  queryClient.setQueryData(sessionKey, sessionOf(mustChangePassword))
  getSession.mockResolvedValue({
    data: sessionOf(mustChangePassword),
    error: null,
  })
  return queryClient
}

const signedOut = (): QueryClient => {
  getSession.mockResolvedValue({ data: null, error: null })
  return makeClient()
}

const unavailable = new ApiError(503, 'down')
const offline = new TypeError('Failed to fetch')

const failing = (failure: Error): QueryClient => {
  if (failure instanceof ApiError) {
    getSession.mockResolvedValue({
      data: null,
      error: {
        status: failure.statusCode,
        message: failure.message,
        code: failure.code,
      },
    })
  } else {
    getSession.mockRejectedValue(failure)
  }
  return makeClient()
}

const caught = async (run: () => Promise<void>): Promise<unknown> => {
  try {
    await run()
  } catch (error) {
    return error
  }
  return undefined
}

const location = { href: '/servers?tab=1' }

describe('requireSession', () => {
  it('passes for a normal session', async () => {
    const queryClient = seeded(false)
    await expect(
      requireSession({ context: { queryClient }, location })
    ).resolves.toBeUndefined()
  })

  it('rechecks an invalidated session instead of trusting it', async () => {
    const queryClient = seeded(false)
    await queryClient.invalidateQueries({
      queryKey: sessionKey,
      refetchType: 'none',
    })
    getSession.mockResolvedValue({ data: null, error: null })
    const error = await caught(() => {
      return requireSession({ context: { queryClient }, location })
    })
    expect(getSession).toHaveBeenCalledOnce()
    expect(isRedirect(error)).toBe(true)
  })

  it('lets /login stay put after an invalidated session is gone', async () => {
    const queryClient = seeded(false)
    await queryClient.invalidateQueries({
      queryKey: sessionKey,
      refetchType: 'none',
    })
    getSession.mockResolvedValue({ data: null, error: null })
    await caught(() => {
      return requireSession({ context: { queryClient }, location })
    })
    await expect(
      redirectIfSignedIn({ context: { queryClient }, search: {} })
    ).resolves.toBeUndefined()
  })

  it('redirects to login when a password change is forced', async () => {
    const queryClient = seeded(true)
    const error = await caught(() => {
      return requireSession({ context: { queryClient }, location })
    })
    expect(isRedirect(error)).toBe(true)
    expect(error).toMatchObject({
      options: { to: '/login', search: { redirect: location.href } },
    })
  })

  it('redirects to login when there is no session', async () => {
    const queryClient = signedOut()
    const error = await caught(() => {
      return requireSession({ context: { queryClient }, location })
    })
    expect(isRedirect(error)).toBe(true)
    expect(error).toMatchObject({
      options: { to: '/login', search: { redirect: location.href } },
    })
  })
})

describe('requireSession setup', () => {
  it.each(['SETUP_REQUIRED', 'SETUP_EXPIRED'])(
    'redirects to /setup on %s',
    async (code) => {
      getSession.mockResolvedValue({
        data: null,
        error: { status: 403, message: 'setup', code },
      })
      const error = await caught(() => {
        return requireSession({
          context: { queryClient: makeClient() },
          location,
        })
      })
      expect(isRedirect(error)).toBe(true)
      expect(error).toMatchObject({ options: { to: '/setup' } })
    }
  )
})

describe('requireSession errors', () => {
  it.each([
    ['a 503', unavailable],
    ['a network error', offline],
  ])('rethrows %s without redirecting', async (_name, failure) => {
    const queryClient = failing(failure)
    const error = await caught(() => {
      return requireSession({ context: { queryClient }, location })
    })
    expect(isRedirect(error)).toBe(false)
    expect(error).toMatchObject({ message: failure.message })
  })
})

describe('redirectIfSignedIn', () => {
  it('redirects to the search target when signed in', async () => {
    const queryClient = seeded(false)
    const error = await caught(() => {
      return redirectIfSignedIn({
        context: { queryClient },
        search: { redirect: '/servers' },
      })
    })
    expect(isRedirect(error)).toBe(true)
    expect(error).toMatchObject({ options: { href: '/servers' } })
  })

  it('stays put during an OAuth step even when signed in', async () => {
    const queryClient = seeded(false)
    await expect(
      redirectIfSignedIn({ context: { queryClient }, search: { sig: 'abc' } })
    ).resolves.toBeUndefined()
  })

  it('loads the session for an OAuth step after a full page load', async () => {
    getSession.mockResolvedValue({ data: sessionOf(true), error: null })
    const queryClient = makeClient()
    await expect(
      redirectIfSignedIn({ context: { queryClient }, search: { sig: 'abc' } })
    ).resolves.toBeUndefined()
    expect(getSession).toHaveBeenCalledOnce()
    expect(queryClient.getQueryData(sessionKey)).toEqual(sessionOf(true))
  })

  it('does nothing when there is no session', async () => {
    const queryClient = signedOut()
    await expect(
      redirectIfSignedIn({ context: { queryClient }, search: {} })
    ).resolves.toBeUndefined()
  })

  it.each([
    ['a 503', unavailable],
    ['a network error', offline],
  ])('rethrows %s', async (_name, failure) => {
    const queryClient = failing(failure)
    const error = await caught(() => {
      return redirectIfSignedIn({ context: { queryClient }, search: {} })
    })
    expect(error).toMatchObject({ message: failure.message })
  })

  it('does nothing when a password change is forced', async () => {
    const queryClient = seeded(true)
    await expect(
      redirectIfSignedIn({ context: { queryClient }, search: {} })
    ).resolves.toBeUndefined()
  })
})
