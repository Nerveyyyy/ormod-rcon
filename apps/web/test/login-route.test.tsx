import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import type { z } from 'zod'

const { signInEmail, signInPasskey, getSession } = vi.hoisted(() => {
  return {
    signInEmail: vi.fn(),
    signInPasskey: vi.fn(),
    getSession: vi.fn(),
  }
})

vi.mock('@/lib/auth-client', async () => {
  const { mockAuthClient } = await import('./helpers/auth-client')
  return mockAuthClient({
    signIn: { email: signInEmail, passkey: signInPasskey },
    getSession,
    twoFactor: { verifyTotp: vi.fn(), verifyBackupCode: vi.fn() },
    changePassword: vi.fn(),
  })
})

vi.mock('@/features/auth/guards', () => {
  return {
    redirectIfSignedIn: vi.fn(),
    requireSession: vi.fn(),
  }
})

import { Route } from '@/routes/login'
import { routeTree } from '@/routeTree.gen'
import { SESSION_KEY } from './helpers/session-key'

const validate = (search: Record<string, unknown>): unknown => {
  return (Route.options.validateSearch as z.ZodType).parse(search)
}

let history: ReturnType<typeof createMemoryHistory>

const renderLogin = (
  session?: unknown,
  seed?: (client: QueryClient) => void,
  path = '/login'
): QueryClient => {
  const queryClient = new QueryClient({
    defaultOptions: { queries: { retry: false } },
  })
  if (session) queryClient.setQueryData(SESSION_KEY, session)
  seed?.(queryClient)
  history = createMemoryHistory({ initialEntries: [path] })
  const router = createRouter({
    routeTree,
    history,
    context: { queryClient },
  })
  render(
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
  return queryClient
}

describe('Route', () => {
  describe('validateSearch', () => {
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

  describe('LoginPage', () => {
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

    it('leaves a signed MCP query untouched on the code step', async () => {
      signInEmail.mockResolvedValue({
        data: { twoFactorRedirect: true },
        error: null,
      })
      const path = '/login?scope=a&ba_param=exp&ba_param=scope&sig=x%2Fy%3D'
      renderLogin(undefined, undefined, path)
      const credentials = async (): Promise<void> => {
        expect(await screen.findByText('Welcome back')).toBeTruthy()
      }

      await credentials()
      fireEvent.change(screen.getByPlaceholderText(/email/i), {
        target: { value: 'a@b.co' },
      })
      fireEvent.change(screen.getByPlaceholderText(/password/i), {
        target: { value: 'pw' },
      })
      fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }))

      expect(await screen.findByText('Two-factor authentication')).toBeTruthy()
      expect(history.location.href).toBe(path)
      fireEvent.click(screen.getByRole('button', { name: /back to sign in/i }))
      await credentials()
      expect(history.location.href).toBe(path)
    })

    it('asks for the passkey after the password, with a way back', async () => {
      signInEmail.mockResolvedValue({
        data: { passkeyRequired: true },
        error: null,
      })
      signInPasskey.mockResolvedValue({ data: {}, error: null })
      getSession.mockResolvedValue({
        data: {
          user: { id: 'u1', email: 'a@b.co', mustChangePassword: true },
          session: { id: 's1' },
        },
        error: null,
      })
      renderLogin()
      const submit = async (): Promise<void> => {
        expect(await screen.findByText('Welcome back')).toBeTruthy()
        fireEvent.change(screen.getByPlaceholderText(/email/i), {
          target: { value: 'a@b.co' },
        })
        fireEvent.change(screen.getByPlaceholderText(/password/i), {
          target: { value: 'pw' },
        })
        fireEvent.click(screen.getByRole('button', { name: /^sign in$/i }))
        expect(
          await screen.findByText('Confirm with your passkey')
        ).toBeTruthy()
      }

      await submit()
      // only a click opens the browser prompt
      expect(signInPasskey).not.toHaveBeenCalled()
      fireEvent.click(screen.getByRole('button', { name: /back to sign in/i }))

      await submit()
      fireEvent.click(screen.getByRole('button', { name: /use your passkey/i }))
      // a forced password change still comes after it
      expect(await screen.findByText('Update your password')).toBeTruthy()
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
})
