import { describe, it, expect, vi, beforeEach } from 'vitest'
import { render, screen, fireEvent, waitFor } from '@testing-library/react'
import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  RouterProvider,
  createMemoryHistory,
  createRouter,
} from '@tanstack/react-router'

const { signInEmail } = vi.hoisted(() => {
  return { signInEmail: vi.fn() }
})

vi.mock('@/lib/auth-client', async (importOriginal) => {
  return {
    ...(await importOriginal<typeof import('@/lib/auth-client')>()),
    authClient: {
      signIn: { email: signInEmail, passkey: vi.fn() },
      twoFactor: { verifyTotp: vi.fn(), verifyBackupCode: vi.fn() },
      changePassword: vi.fn(),
    },
  }
})

vi.mock('@/features/auth/guards', () => {
  return {
    redirectIfSignedIn: vi.fn(),
    requireSession: vi.fn(),
  }
})

import { Route } from '@/routes/login'
import { routeTree } from '@/routeTree.gen'
import { sessionKey } from '@/features/auth/queries'

const validate = (search: Record<string, unknown>): unknown => {
  const fn = Route.options.validateSearch as (
    s: Record<string, unknown>
  ) => unknown
  return fn(search)
}

const renderLogin = (
  session?: unknown,
  seed?: (client: QueryClient) => void,
  path = '/login'
): QueryClient => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  if (session) queryClient.setQueryData(sessionKey, session)
  seed?.(queryClient)
  const router = createRouter({
    routeTree,
    history: createMemoryHistory({ initialEntries: [path] }),
    context: { queryClient },
  })
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
  return queryClient
}

describe('login validateSearch', () => {
  it('keeps internal paths', () => {
    expect(validate({ redirect: '/users' })).toEqual({ redirect: '/users' })
    expect(validate({ redirect: '/users?x=1' })).toEqual({
      redirect: '/users?x=1',
    })
  })

  it.each([
    ['//evil.com'],
    ['https://evil.com'],
    ['/\\evil.com'],
    ['evil'],
    [42],
    [undefined],
  ])('drops %s', (value) => {
    expect(validate({ redirect: value })).toEqual({ redirect: undefined })
  })

  it('keeps the OAuth signature', () => {
    expect(validate({ sig: 'abc' })).toEqual({
      redirect: undefined,
      sig: 'abc',
    })
  })

  it('keeps only the two-factor step', () => {
    expect(validate({ step: 'twoFactor' })).toMatchObject({
      step: 'twoFactor',
    })
    expect(validate({ step: 'other' })).toMatchObject({ step: undefined })
  })

  it('drops a missing redirect', () => {
    expect(validate({})).toEqual({ redirect: undefined })
  })
})

describe('login step machine', () => {
  beforeEach(() => {
    vi.clearAllMocks()
  })

  it('starts on credentials, moves to two-factor and back', async () => {
    signInEmail.mockResolvedValue({
      data: { twoFactorRedirect: true },
      error: null,
    })
    renderLogin()

    expect(await screen.findByText('Welcome back')).toBeTruthy()
    fireEvent.change(screen.getByPlaceholderText(/email/i), {
      target: { value: 'a@b.co' },
    })
    fireEvent.change(screen.getByPlaceholderText(/password/i), {
      target: { value: 'pw' },
    })
    fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }))

    expect(await screen.findByText('Two-factor authentication')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /back to sign in/i }))

    expect(await screen.findByText('Welcome back')).toBeTruthy()
  })

  it('opens on the two-factor step from the URL and goes back', async () => {
    renderLogin(undefined, undefined, '/login?step=twoFactor')

    expect(await screen.findByText('Two-factor authentication')).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /back to sign in/i }))

    expect(await screen.findByText('Welcome back')).toBeTruthy()
  })

  it('starts on change-password when the cached session must change it', async () => {
    renderLogin({
      user: {
        id: 'u1',
        email: 'a@b.co',
        name: 'A',
        mustChangePassword: true,
      },
      session: { id: 's1' },
    })

    expect(await screen.findByText('Update your password')).toBeTruthy()
  })

  it('clears the previous session cache once mounted', async () => {
    const queryClient = renderLogin(undefined, (client) => {
      client.setQueryData(['invites'], [{ id: 'i1' }])
    })

    expect(await screen.findByText('Welcome back')).toBeTruthy()
    await waitFor(() => {
      expect(queryClient.getQueryData(['invites'])).toBeUndefined()
    })
  })
})
