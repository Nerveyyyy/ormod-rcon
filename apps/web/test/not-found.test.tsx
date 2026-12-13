import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { render, screen } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'

const { getSession } = vi.hoisted(() => {
  return { getSession: vi.fn() }
})

vi.mock('@/lib/auth-client', async () => {
  const { mockAuthClient } = await import('./helpers/auth-client')
  return mockAuthClient({ getSession, signOut: vi.fn() })
})

vi.mock('@/features/auth/permissions', async (importOriginal) => {
  return {
    ...(await importOriginal<typeof import('@/features/auth/permissions')>()),
    useAccess: (): { canAny: () => boolean } => {
      return {
        canAny: () => {
          return true
        },
      }
    },
  }
})

vi.mock('@/features/servers/use-server-stream', () => {
  return { useServerStatuses: vi.fn() }
})

import { NotFound } from '@/components/layout/not-found'
import { Route as RootRoute } from '@/routes/__root'

const TITLE = 'Page not found'

const renderAt = (path: string, user: unknown): void => {
  getSession.mockResolvedValue({
    data: user ? { user, session: { id: 's1' } } : null,
    error: null,
  })
  const root = createRootRoute({ notFoundComponent: NotFound })
  const home = createRoute({
    getParentRoute: () => {
      return root
    },
    path: '/',
    component: () => {
      return <div data-testid="home" />
    },
  })
  const router = createRouter({
    routeTree: root.addChildren([home]),
    history: createMemoryHistory({ initialEntries: [path] }),
  })
  render(
    <QueryClientProvider client={new QueryClient()}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
}

describe('NotFound', () => {
  it('signed out, shows the auth layout with a link to the dashboard', async () => {
    renderAt('/nope', null)

    expect(await screen.findByText(TITLE)).toBeTruthy()
    expect(screen.queryByTestId('home')).toBeNull()
    expect(screen.queryByRole('navigation')).toBeNull()
    const link = screen.getByRole('link', { name: 'Go to the dashboard' })
    expect(link.getAttribute('href')).toBe('/')
  })

  it('signed in, shows inside the dashboard shell', async () => {
    renderAt('/nope/zzz', { id: 'u1', mustChangePassword: false })

    expect(await screen.findByText(TITLE)).toBeTruthy()
    expect(
      screen.getAllByRole('link', { name: 'Bans' }).length
    ).toBeGreaterThan(0)
  })

  it('treats a forced password change as signed out', async () => {
    renderAt('/nope', { id: 'u1', mustChangePassword: true })

    expect(await screen.findByText(TITLE)).toBeTruthy()
    expect(screen.queryByRole('link', { name: 'Bans' })).toBeNull()
  })

  it('is set on the real root route', () => {
    expect(RootRoute.options.notFoundComponent).toBe(NotFound)
  })
})
