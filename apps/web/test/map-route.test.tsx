import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import type { JSX, ReactNode } from 'react'
import { afterEach, describe, expect, it, vi } from 'vitest'

const { playerMap } = vi.hoisted(() => {
  return { playerMap: vi.fn() }
})

vi.mock('@/features/auth/guards', () => {
  return { redirectIfSignedIn: vi.fn(), requireSession: vi.fn() }
})

vi.mock('@/components/layout/app-layout', () => {
  return {
    AppLayout: ({ children }: { children: ReactNode }): ReactNode => {
      return children
    },
  }
})

vi.mock('@/features/map/player-map', () => {
  return {
    PlayerMap: (props: object): null => {
      playerMap(props)
      return null
    },
  }
})

vi.mock('@/features/auth/permissions', async (importOriginal) => {
  return {
    ...(await importOriginal<object>()),
    canAnyInRoute: async () => {
      return true
    },
    useAccess: () => {
      return {
        serversWhere: () => {
          return [
            { id: 'a', name: 'Alpha' },
            { id: 'b', name: 'Bravo' },
          ]
        },
      }
    },
  }
})

import { routeTree } from '@/routeTree.gen'

const open = (path: string): ReturnType<typeof createMemoryHistory> => {
  const queryClient = new QueryClient()
  const history = createMemoryHistory({ initialEntries: [path] })
  const router = createRouter({ routeTree, history, context: { queryClient } })
  const page: JSX.Element = (
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
    </QueryClientProvider>
  )
  render(page)
  return history
}

const options = async (): Promise<(string | null)[]> => {
  const picker = await screen.findByRole('combobox', { name: 'Server' })
  return [...picker.children].map((option) => {
    return option.textContent
  })
}

// jsdom has neither, the tabs use both
Element.prototype.scrollIntoView = vi.fn()
vi.stubGlobal(
  'ResizeObserver',
  class {
    observe = vi.fn()
    disconnect = vi.fn()
  }
)

afterEach(cleanup)

describe('/map', () => {
  it('offers all servers in the heat map only', async () => {
    const history = open('/map')
    expect(await options()).toEqual(['Alpha', 'Bravo'])

    fireEvent.click(screen.getByRole('tab', { name: 'Heat map' }))
    await screen.findByRole('option', { name: 'All servers' })
    expect(await options()).toEqual(['All servers', 'Alpha', 'Bravo'])
    expect(history.location.search).toBe('?view=heat')
  })

  it('asks for every server without an id', async () => {
    open('/map?view=heat&server=all&kind=time')
    await options()
    expect(playerMap).toHaveBeenLastCalledWith(
      expect.objectContaining({
        filters: { serverId: undefined, kind: 'time', range: '24h' },
      })
    )
  })

  it('goes back to one server in the live view', async () => {
    open('/map?server=all')
    const picker = await screen.findByRole('combobox', { name: 'Server' })
    expect((picker as HTMLSelectElement).value).toBe('a')
    expect(playerMap).toHaveBeenLastCalledWith(
      expect.objectContaining({ serverId: 'a', filters: undefined })
    )
  })
})
