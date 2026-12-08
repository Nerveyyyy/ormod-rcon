import { describe, it, expect } from 'vitest'
import { render, screen } from '@testing-library/react'
import {
  RouterProvider,
  createMemoryHistory,
  createRootRoute,
  createRoute,
  createRouter,
} from '@tanstack/react-router'
import { NotFound } from '@/components/layout/not-found'
import { Route as RootRoute } from '@/routes/__root'

const TITLE = 'Page not found'

const buildRouter = (path: string) => {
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
  return createRouter({
    routeTree: root.addChildren([home]),
    history: createMemoryHistory({ initialEntries: [path] }),
  })
}

describe('NotFound', () => {
  it('shows the title and a link to the dashboard for an unknown path', async () => {
    render(<RouterProvider router={buildRouter('/nope')} />)

    expect(await screen.findByText(TITLE)).toBeTruthy()
    expect(screen.queryByTestId('home')).toBeNull()
    const link = screen.getByRole('link', { name: 'Go to the dashboard' })
    expect(link.getAttribute('href')).toBe('/')
  })

  it('is set on the real root route', () => {
    expect(RootRoute.options.notFoundComponent).toBe(NotFound)
  })
})
