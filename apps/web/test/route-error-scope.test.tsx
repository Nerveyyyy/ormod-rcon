import { afterEach, beforeEach, describe, it, expect, vi } from 'vitest'
import { act, render, screen } from '@testing-library/react'
import {
  Outlet,
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router'
import { RouteError } from '@/components/layout/route-error'
import { Route as AppRoute } from '@/routes/_app'
import { Route as RootRoute } from '@/routes/__root'

const Boom = (): never => {
  throw new Error('boom')
}

const TITLE = "Couldn't load this page"

const buildRouter = (scoped: boolean) => {
  const root = createRootRoute(scoped ? { errorComponent: RouteError } : {})
  const layout = createRoute({
    getParentRoute: () => {
      return root
    },
    id: '_app',
    component: () => {
      return (
        <div data-testid="shell">
          <Outlet />
        </div>
      )
    },
    ...(scoped ? { errorComponent: RouteError } : {}),
  })
  const users = createRoute({
    getParentRoute: () => {
      return layout
    },
    path: '/users',
    component: Boom,
  })
  const home = createRoute({
    getParentRoute: () => {
      return layout
    },
    path: '/home',
    component: () => {
      return <div data-testid="home" />
    },
  })
  return createRouter({
    routeTree: root.addChildren([layout.addChildren([users, home])]),
    history: createMemoryHistory({ initialEntries: ['/users'] }),
    ...(scoped ? {} : { defaultErrorComponent: RouteError }),
  })
}

describe('route error scope', () => {
  beforeEach(() => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
  })

  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('replaces the dashboard shell instead of nesting inside it', async () => {
    render(<RouterProvider router={buildRouter(true)} />)

    expect(await screen.findByText(TITLE)).toBeTruthy()
    expect(screen.queryByTestId('shell')).toBeNull()
  })

  it('nests the error inside the shell with only a default error component', async () => {
    render(<RouterProvider router={buildRouter(false)} />)

    expect(await screen.findByText(TITLE)).toBeTruthy()
    expect(screen.getByTestId('shell').textContent).toContain(TITLE)
  })

  it('restores the shell and sibling page after navigating away from an error', async () => {
    const router = buildRouter(true)
    render(<RouterProvider router={router} />)
    await screen.findByText(TITLE)

    await act(async () => {
      router.history.push('/home')
    })

    expect(await screen.findByTestId('home')).toBeTruthy()
    expect(screen.queryByText(TITLE)).toBeNull()
    expect(screen.getByTestId('shell')).toBeTruthy()
  })

  it('sets RouteError on the real root and _app routes', () => {
    expect(RootRoute.options.errorComponent).toBe(RouteError)
    expect(AppRoute.options.errorComponent).toBe(RouteError)
  })
})
