import { MutationCache, QueryCache, QueryClient } from '@tanstack/react-query'
import { toast } from 'sonner'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  createSessionLostHandler,
  endSession,
  isSessionLost,
} from '@/features/auth/session'
import { ApiError } from '@/lib/api'
import { SESSION_KEY } from './helpers/session-key'

vi.mock('sonner', () => {
  return { toast: vi.fn() }
})

const unauthorized = new ApiError(401, 'unauthorized')
const passwordChange = new ApiError(403, 'change', 'PASSWORD_CHANGE_REQUIRED')

describe('isSessionLost', () => {
  it.each([
    ['a 401', unauthorized, true],
    ['a forced password change', passwordChange, true],
    ['another 403', new ApiError(403, 'no', 'fresh_session_required'), false],
    ['a 400', new ApiError(400, 'bad'), false],
    ['a 500', new ApiError(500, 'down'), false],
    ['a plain error', new Error('x'), false],
    ['a non-error', undefined, false],
  ])('%s', (_name, error, expected) => {
    expect(isSessionLost(error)).toBe(expected)
  })
})

describe('endSession', () => {
  it('removes the session, navigates, then clears queries and mutations', async () => {
    const client = new QueryClient()
    client.setQueryData(SESSION_KEY, { id: 'u1' })
    client.setQueryData(['servers'], [])
    await client
      .getMutationCache()
      .build(client, {
        mutationFn: () => {
          return Promise.resolve()
        },
      })
      .execute({ password: 'secret' })

    const seen: Record<string, number> = {}
    const navigate = vi.fn(() => {
      seen.session = client.getQueryCache().find({ queryKey: SESSION_KEY })
        ? 1
        : 0
      seen.queries = client.getQueryCache().getAll().length
      seen.mutations = client.getMutationCache().getAll().length
      return Promise.resolve()
    })

    await endSession(navigate, client, '/servers?x=1')

    expect(navigate).toHaveBeenCalledWith({
      to: '/login',
      search: { redirect: '/servers?x=1' },
      replace: true,
    })
    expect(seen).toEqual({ session: 0, queries: 1, mutations: 1 })
    expect(client.getQueryCache().getAll()).toHaveLength(0)
    expect(client.getMutationCache().getAll()).toHaveLength(0)
  })

  it('navigates with an empty search without a redirect', async () => {
    const navigate = vi.fn(() => {
      return Promise.resolve()
    })
    await endSession(navigate, new QueryClient())
    expect(navigate).toHaveBeenCalledWith({
      to: '/login',
      search: {},
      replace: true,
    })
  })
})

describe('createSessionLostHandler', () => {
  const router = {
    state: { location: { pathname: '/servers', href: '/servers?tab=1' } },
    navigate: vi.fn(),
  }

  const makeClient = (): QueryClient => {
    const created: QueryClient = new QueryClient({
      defaultOptions: { queries: { retry: false } },
      queryCache: new QueryCache({
        onError: (error, query) => {
          void handler(error, query)
        },
      }),
      mutationCache: new MutationCache({
        onError: (error, _variables, _result, mutation) => {
          void handler(error, mutation)
        },
      }),
    })
    const handler = createSessionLostHandler(() => {
      return router
    }, created)
    return created
  }

  let client: QueryClient

  const failQuery = async (
    error: Error,
    meta?: { authFlow?: boolean },
    key = ['plain']
  ): Promise<void> => {
    await client
      .fetchQuery({
        queryKey: key,
        queryFn: () => {
          return Promise.reject(error)
        },
        meta,
      })
      .catch(() => {
        // the cache handler is under test, not the rejection
      })
  }

  beforeEach(() => {
    vi.mocked(toast).mockClear()
    router.navigate.mockReset()
    router.navigate.mockResolvedValue(undefined)
    router.state.location.pathname = '/servers'
    client = makeClient()
    client.setQueryData(['keep'], 1)
  })

  it('sends a 401 from a plain query to login and clears the cache', async () => {
    await failQuery(unauthorized)
    await vi.waitFor(() => {
      expect(client.getQueryCache().getAll()).toHaveLength(0)
    })
    expect(router.navigate).toHaveBeenCalledWith({
      to: '/login',
      search: { redirect: '/servers?tab=1' },
      replace: true,
    })
  })

  it('tells the user they were signed out', async () => {
    await failQuery(unauthorized)
    expect(toast).toHaveBeenCalledWith(
      'You were signed out. Sign in again to continue.'
    )
  })

  it('stays silent when the error is not a lost session', async () => {
    await failQuery(new ApiError(403, 'no', 'forbidden'))
    await failQuery(unauthorized, { authFlow: true })
    expect(toast).not.toHaveBeenCalled()
  })

  it('triggers on a forced password change', async () => {
    await failQuery(passwordChange)
    expect(router.navigate).toHaveBeenCalledOnce()
    expect(toast).toHaveBeenCalledWith('Change your password to continue.')
  })

  it('ignores another 403', async () => {
    await failQuery(new ApiError(403, 'no', 'forbidden'))
    expect(router.navigate).not.toHaveBeenCalled()
  })

  it('ignores a 401 from an authFlow query', async () => {
    await failQuery(unauthorized, { authFlow: true })
    expect(router.navigate).not.toHaveBeenCalled()
  })

  it('ignores a 401 from an authFlow mutation', async () => {
    await client
      .getMutationCache()
      .build(client, {
        meta: { authFlow: true },
        mutationFn: () => {
          return Promise.reject(unauthorized)
        },
      })
      .execute(undefined)
      .catch(() => {
        // the cache handler is under test, not the rejection
      })
    expect(router.navigate).not.toHaveBeenCalled()
  })

  it('handles a 401 from a plain mutation', async () => {
    await client
      .getMutationCache()
      .build(client, {
        mutationFn: () => {
          return Promise.reject(unauthorized)
        },
      })
      .execute(undefined)
      .catch(() => {
        // the cache handler is under test, not the rejection
      })
    expect(router.navigate).toHaveBeenCalledOnce()
  })

  it('does nothing on the login page', async () => {
    router.state.location.pathname = '/login'
    await failQuery(unauthorized)
    expect(router.navigate).not.toHaveBeenCalled()
  })

  it('navigates once for a burst of 401s', async () => {
    await Promise.all([
      failQuery(unauthorized, undefined, ['a']),
      failQuery(unauthorized, undefined, ['b']),
    ])
    expect(router.navigate).toHaveBeenCalledOnce()
  })
})
