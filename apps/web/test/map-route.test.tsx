import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import {
  createMemoryHistory,
  createRouter,
  RouterProvider,
} from '@tanstack/react-router'
import {
  act,
  cleanup,
  fireEvent,
  render,
  screen,
  waitFor,
} from '@testing-library/react'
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

import type { HeatFilters } from '@/features/map/queries'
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

// the heat map has no server combobox to wait for
const shown = async (): Promise<void> => {
  await waitFor(() => {
    expect(playerMap).toHaveBeenCalled()
  })
}

// opens the server list, ticks and closes it, as the browser would
const tick = async (...names: string[]): Promise<void> => {
  const list = await waitFor(() => {
    return document.querySelector('[popover][aria-label="Server"]')!
  })
  await screen.findByRole('checkbox', { name: 'All servers', hidden: true })
  const toggle = (type: string, newState: string): void => {
    fireEvent(list, Object.assign(new Event(type), { newState }))
  }
  act(() => {
    toggle('beforetoggle', 'open')
  })
  for (const name of names) {
    fireEvent.click(screen.getByRole('checkbox', { name, hidden: true }))
  }
  act(() => {
    toggle('toggle', 'closed')
  })
}

afterEach(() => {
  cleanup()
  localStorage.clear()
  vi.clearAllMocks()
})

describe('/map', () => {
  it('opens the timeline from the url', async () => {
    const history = open(
      '/map?view=timeline&player=%221%22&from=1797530000000&span=3h&at=1797531000000'
    )
    await options()
    expect(playerMap).toHaveBeenLastCalledWith(
      expect.objectContaining({
        steamId: '1',
        filters: undefined,
        past: { from: 1_797_530_000_000, span: '3h', at: 1_797_531_000_000 },
      })
    )
    act(() => {
      playerMap.mock.lastCall![0].onPastChange({ from: undefined, span: '1h' })
    })
    await waitFor(() => {
      expect(history.location.search).toBe('?view=timeline&player=%221%22')
    })
  })

  it('drops what is not a moment or a span', async () => {
    open('/map?view=timeline&from=-5&span=9h&at=9e99')
    await options()
    expect(playerMap).toHaveBeenLastCalledWith(
      expect.objectContaining({
        past: { from: undefined, span: '1h', at: undefined },
      })
    )
  })

  it('offers a list of servers in the heat map only', async () => {
    const history = open('/map')
    expect(await options()).toEqual(['Alpha', 'Bravo'])
    expect(history.location.search).toBe('?view=live')

    fireEvent.click(screen.getByRole('tab', { name: 'Heat map' }))
    await screen.findByRole('checkbox', { name: 'All servers', hidden: true })
    expect(screen.queryByRole('combobox', { name: 'Server' })).toBeNull()
    expect(history.location.search).toBe('?view=heat')
  })

  it('asks for every server without an id', async () => {
    open('/map?view=heat&server=all&kind=time')
    await shown()
    expect(playerMap).toHaveBeenLastCalledWith(
      expect.objectContaining({
        filters: {
          serverIds: undefined,
          kind: 'time',
          range: '24h',
          start: undefined,
          end: undefined,
          steamId: undefined,
          hideStays: true,
          by: undefined,
        },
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

  const lastProps = (): {
    filters: HeatFilters
    onFiltersChange: (next: Partial<HeatFilters>) => void
  } => {
    return playerMap.mock.lastCall![0]
  }

  it('hides the longest stays unless one player is picked', async () => {
    open('/map?view=heat&kind=time')
    await shown()
    expect(lastProps().filters.hideStays).toBe(true)
    cleanup()
    vi.clearAllMocks()
    open('/map?view=heat&kind=time&player=%221%22')
    await shown()
    expect(lastProps().filters.hideStays).toBe(false)
  })

  it('keeps the switch in the url once it is flipped, until a player changes', async () => {
    const history = open('/map?view=heat&kind=time')
    await shown()
    act(() => {
      lastProps().onFiltersChange({ hideStays: false })
    })
    await waitFor(() => {
      expect(history.location.search).toBe('?view=heat&kind=time&stays=show')
    })
    expect(lastProps().filters.hideStays).toBe(false)
    act(() => {
      lastProps().onFiltersChange({ steamId: '1' })
    })
    await waitFor(() => {
      expect(history.location.search).toBe(
        '?view=heat&kind=time&player=%221%22'
      )
    })
    expect(lastProps().filters.hideStays).toBe(false)
    act(() => {
      lastProps().onFiltersChange({ hideStays: true })
    })
    await waitFor(() => {
      expect(history.location.search).toContain('stays=hide')
    })
    act(() => {
      lastProps().onFiltersChange({ steamId: undefined })
    })
    await waitFor(() => {
      expect(history.location.search).toBe('?view=heat&kind=time')
    })
    expect(lastProps().filters.hideStays).toBe(true)
  })

  it('leaves visitors for one player and forgets the cause on another kind', async () => {
    const history = open('/map?view=heat&kind=visitors&player=%221%22')
    await shown()
    expect(lastProps().filters.kind).toBe('time')
    cleanup()
    vi.clearAllMocks()
    const other = open('/map?view=heat&by=machine')
    await shown()
    expect(lastProps().filters).toMatchObject({
      by: 'machine',
    })
    act(() => {
      lastProps().onFiltersChange({ kind: 'time' })
    })
    await waitFor(() => {
      expect(other.location.search).toBe('?view=heat&kind=time')
    })
    expect(history.location.search).toContain('player=%221%22')
  })

  it('applies the ticked servers once, when the list closes', async () => {
    const history = open('/map?view=heat')
    await shown()
    const changes = vi.fn()
    history.subscribe(changes)
    await tick('Bravo')
    await waitFor(() => {
      expect(lastProps().filters.serverIds).toEqual(['a'])
    })
    expect(changes).toHaveBeenCalledTimes(1)
    expect(screen.getByRole('button', { name: 'Alpha' })).toBeDefined()
    await tick('Bravo')
    await waitFor(() => {
      expect(history.location.search).toBe('?view=heat')
    })
    expect(lastProps().filters.serverIds).toBeUndefined()
  })

  it('keeps the old servers when none is ticked', async () => {
    const history = open('/map?view=heat&servers=%5B%22b%22%5D')
    await shown()
    await tick('Bravo')
    expect(lastProps().filters.serverIds).toEqual(['b'])
    expect(history.location.search).toContain('servers=')
  })

  it('forgets servers the member cannot see', async () => {
    open('/map?view=heat&servers=%5B%22gone%22%5D')
    await shown()
    expect(lastProps().filters.serverIds).toBeUndefined()
  })

  it('brings the choices back on a plain /map', async () => {
    open('/map?view=heat')
    await shown()
    await tick('Alpha')
    act(() => {
      lastProps().onFiltersChange({ kind: 'time' })
    })
    act(() => {
      lastProps().onFiltersChange({ start: '2026-12-01', end: '2026-12-07' })
    })
    act(() => {
      lastProps().onFiltersChange({ hideStays: false })
    })
    await waitFor(() => {
      expect(lastProps().filters.hideStays).toBe(false)
    })
    cleanup()
    vi.clearAllMocks()
    const history = open('/map')
    await shown()
    expect(lastProps().filters).toMatchObject({
      serverIds: ['b'],
      kind: 'time',
      start: '2026-12-01',
      end: '2026-12-07',
      hideStays: false,
    })
    expect(history.location.search).toContain('view=heat')
  })

  it('stays on Live after the heat map, and keeps it on the sidebar link', async () => {
    const history = open('/map?view=heat&kind=time')
    await shown()
    fireEvent.click(screen.getByRole('tab', { name: 'Live' }))
    await options()
    expect(history.location.search).toBe('?view=live&kind=time')
    fireEvent.click(screen.getByRole('tab', { name: 'Heat map' }))
    await screen.findByRole('checkbox', { name: 'All servers', hidden: true })
    act(() => {
      history.push('/map')
    })
    await waitFor(() => {
      expect(history.location.search).toBe('?view=heat')
    })
    expect(lastProps().filters).toBeDefined()
  })

  it('leaves a link to a player or a server as it is', async () => {
    localStorage.setItem('ormod.map', '{"view":"heat"}')
    const history = open('/map?server=b&bases=true')
    const picker = await screen.findByRole('combobox', { name: 'Server' })
    expect((picker as HTMLSelectElement).value).toBe('b')
    expect(history.location.search).toBe('?server=b&bases=true')
    expect(lastProps().filters).toBeUndefined()
  })

  it('starts on Live when what was saved cannot be read', async () => {
    localStorage.setItem('ormod.map', 'nonsense')
    const history = open('/map')
    await options()
    expect(history.location.search).toBe('?view=live')
  })
})
