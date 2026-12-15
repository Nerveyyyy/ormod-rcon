import { QueryClient, QueryClientProvider } from '@tanstack/react-query'
import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'

const signOut = vi.fn()
const navigate = vi.hoisted(() => {
  return vi.fn()
})

const toastError = vi.hoisted(() => {
  return vi.fn()
})
const signOutFails = vi.hoisted(() => {
  return { value: false }
})

const signOutPending = vi.hoisted(() => {
  return { value: false }
})
const canInvite = vi.hoisted(() => {
  return { value: false }
})
const viewOnly = vi.hoisted(() => {
  return { value: false }
})

vi.mock('@/features/auth/permissions', () => {
  return {
    useCan: (): boolean => {
      return canInvite.value && !viewOnly.value
    },
    useRoleCan: (): boolean => {
      return canInvite.value
    },
    useViewOnly: (): boolean => {
      return viewOnly.value
    },
    useAccess: (): { canAny: () => boolean } => {
      return {
        canAny: () => {
          return true
        },
      }
    },
    canInRoute: vi.fn(),
  }
})

const params = vi.hoisted(() => {
  return { value: {} as { serverId?: string } }
})

interface MutateOptions {
  onSuccess?: () => void
  onError?: (error: unknown) => void
}

vi.mock('sonner', () => {
  return { toast: { error: toastError } }
})

vi.mock('@/features/auth/guards', () => {
  return { requireSession: vi.fn() }
})

vi.mock('@/features/servers/use-server-stream', () => {
  return { useServerStatuses: vi.fn() }
})

vi.mock('@/lib/api', async (importOriginal) => {
  return {
    ...(await importOriginal<typeof import('@/lib/api')>()),
    api: (path: string): Promise<unknown> => {
      if (path === '/api/community') {
        return Promise.resolve({ name: 'Brazen', logo: null })
      }
      if (path === '/api/servers') {
        return Promise.resolve({
          items: [
            {
              id: 's1',
              name: 'Brazen EU1',
              status: { state: 'online', lastError: null },
            },
          ],
          nextCursor: null,
        })
      }
      return Promise.resolve({
        items: [
          {
            steamId: '76561198000000001',
            name: 'rustgear',
            ip: null,
            joinedAt: '2026-12-13T10:00:00.000Z',
          },
        ],
      })
    },
  }
})

vi.mock('@/features/auth/queries', () => {
  return {
    sessionQueryOptions: { queryKey: ['session'] },
    useSignOut: (): {
      isPending: boolean
      mutate: (vars: undefined, opts?: MutateOptions) => void
    } => {
      return {
        isPending: signOutPending.value,
        mutate: (vars: undefined, opts?: MutateOptions): void => {
          signOut(vars)
          if (signOutFails.value) {
            opts?.onError?.(new Error('boom'))
            return
          }
          opts?.onSuccess?.()
        },
      }
    },
  }
})

vi.mock('@tanstack/react-router', () => {
  return {
    createFileRoute: () => {
      return (options: Record<string, unknown>): { options: unknown } => {
        return { options }
      }
    },
    Outlet: (): null => {
      return null
    },
    Link: ({
      children,
      className,
    }: {
      children: React.ReactNode
      className?: string
    }): React.ReactNode => {
      return (
        <a href="/x" className={className}>
          {children}
        </a>
      )
    },
    useNavigate: (): typeof navigate => {
      return navigate
    },
    useParams: (): { serverId?: string } => {
      return params.value
    },
    useRouterState: (): string => {
      return '/servers/$serverId/logs'
    },
  }
})

import { DashboardShell } from '@/components/layout/dashboard-shell'
import type { SidebarServer } from '@/components/layout/sidebar'
import { Sidebar } from '@/components/layout/sidebar'
import { Route } from '@/routes/_app'

describe('DashboardShell', () => {
  const renderShell = (): void => {
    render(
      <DashboardShell scope="Brazen" sidebar={<a href="/players">Players</a>}>
        body
      </DashboardShell>
    )
  }

  it('has a skip link that targets the main landmark', () => {
    renderShell()
    const skip = screen.getByRole('link', { name: 'Skip to content' })
    expect(skip.getAttribute('href')).toBe('#main')
    expect(screen.getByRole('main').id).toBe('main')
  })

  it('opens the menu, closes it on Escape and returns focus to the button', () => {
    renderShell()
    const menu = screen.getByRole('button', { name: 'Open menu' })
    expect(menu.getAttribute('aria-expanded')).toBe('false')
    expect(menu.getAttribute('aria-controls')).toBe('app-drawer')

    fireEvent.click(menu)
    expect(menu.getAttribute('aria-expanded')).toBe('true')

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(menu.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(menu)
  })

  it('closes the menu when a link in the drawer is followed', () => {
    renderShell()
    const menu = screen.getByRole('button', { name: 'Open menu' })
    fireEvent.click(menu)
    fireEvent.click(screen.getByRole('link', { name: 'Players' }))
    expect(menu.getAttribute('aria-expanded')).toBe('false')
  })
})

const server = (id: string, name: string): SidebarServer => {
  return { id, name, tone: 'ok', stateLabel: 'Online', online: 3 }
}

describe('Sidebar', () => {
  beforeEach(() => {
    canInvite.value = false
  })

  it('shows the Members link only when the role can invite', () => {
    const { unmount } = render(
      <Sidebar servers={[]} canAddServer={false} onSignOut={vi.fn()} />
    )
    expect(screen.queryByRole('link', { name: 'Members' })).toBeNull()
    unmount()
    canInvite.value = true
    render(<Sidebar servers={[]} canAddServer={false} onSignOut={vi.fn()} />)
    expect(screen.getByRole('link', { name: 'Members' })).toBeTruthy()
  })

  it('labels the navigation and signs out', () => {
    const onSignOut = vi.fn()
    render(<Sidebar servers={[]} canAddServer={false} onSignOut={onSignOut} />)
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeTruthy()
    fireEvent.click(screen.getByRole('button', { name: /sign out/i }))
    expect(onSignOut).toHaveBeenCalledOnce()
  })

  it('disables sign out while signing out', () => {
    render(
      <Sidebar
        servers={[]}
        canAddServer={false}
        onSignOut={vi.fn()}
        signingOut
      />
    )
    expect(screen.getByRole('button', { name: /sign out/i })).toHaveProperty(
      'disabled',
      true
    )
  })

  it('opens the pages of the server in scope only', () => {
    render(
      <Sidebar
        servers={[server('a', 'EU1'), server('b', 'NA1')]}
        currentServerId="a"
        canAddServer={false}
        onSignOut={vi.fn()}
      />
    )
    expect(screen.getAllByRole('link', { name: 'Logs' })).toHaveLength(1)
    expect(screen.getByRole('link', { name: /NA1/ })).toBeTruthy()
  })

  it('shows a filter from eight servers and narrows the list', () => {
    const many = Array.from({ length: 8 }, (_, index) => {
      return server(String(index), `Server ${index}`)
    })
    render(<Sidebar servers={many} canAddServer={false} onSignOut={vi.fn()} />)
    fireEvent.change(screen.getByRole('searchbox'), {
      target: { value: 'server 4' },
    })
    expect(screen.getAllByRole('link', { name: /Server \d/ })).toHaveLength(1)
  })

  it('lists the only server as its own group, with no server list', () => {
    render(
      <Sidebar
        servers={[server('a', 'EU1')]}
        canAddServer={false}
        onSignOut={vi.fn()}
      />
    )
    expect(screen.queryByText('Servers')).toBeNull()
    expect(screen.queryByRole('searchbox')).toBeNull()
    expect(screen.getByRole('list', { name: 'EU1' })).toBeTruthy()
    expect(screen.getAllByRole('link', { name: 'Logs' })).toHaveLength(1)
  })

  it('pins the open server below a long list', () => {
    const many = Array.from({ length: 30 }, (_, index) => {
      return server(String(index), `Server ${index}`)
    })
    render(
      <Sidebar
        servers={many}
        currentServerId="12"
        canAddServer={false}
        onSignOut={vi.fn()}
      />
    )
    expect(screen.getByRole('list', { name: 'Server 12' })).toBeTruthy()
    fireEvent.change(screen.getByRole('searchbox'), {
      target: { value: 'server 3' },
    })
    expect(screen.getAllByRole('link', { name: 'Logs' })).toHaveLength(1)
  })

  it('offers add server only when allowed', () => {
    const { rerender } = render(
      <Sidebar servers={[]} canAddServer={false} onSignOut={vi.fn()} />
    )
    expect(screen.queryByRole('link', { name: 'Add server' })).toBeNull()
    rerender(<Sidebar servers={[]} canAddServer onSignOut={vi.fn()} />)
    expect(screen.getByRole('link', { name: 'Add server' })).toBeTruthy()
  })
})

describe('AppLayout', () => {
  const AppLayout = Route.options.component as () => React.JSX.Element

  beforeEach(() => {
    vi.clearAllMocks()
    signOutFails.value = false
    signOutPending.value = false
    params.value = {}
    viewOnly.value = false
    navigate.mockReset()
  })

  const renderLayout = (client: QueryClient) => {
    return render(
      <QueryClientProvider client={client}>
        <AppLayout />
      </QueryClientProvider>
    )
  }

  it('signs out, navigates to login, then clears the cache', async () => {
    const client = new QueryClient()
    client.setQueryData(['marker'], [])
    let clearedAtNavigate: boolean | undefined
    navigate.mockImplementation(() => {
      clearedAtNavigate = client.getQueryData(['marker']) === undefined
      return Promise.resolve()
    })
    renderLayout(client)
    fireEvent.click(screen.getByRole('button', { name: /sign out/i }))
    expect(signOut).toHaveBeenCalledOnce()
    await waitFor(() => {
      expect(client.getQueryData(['marker'])).toBeUndefined()
    })
    expect(navigate).toHaveBeenCalledWith({
      to: '/login',
      search: {},
      replace: true,
    })
    expect(clearedAtNavigate).toBe(false)
  })

  it('disables the sign out button while pending', () => {
    signOutPending.value = true
    renderLayout(new QueryClient())
    expect(screen.getByRole('button', { name: /sign out/i })).toHaveProperty(
      'disabled',
      true
    )
  })

  it('shows an error toast and stays put when sign out fails', () => {
    signOutFails.value = true
    renderLayout(new QueryClient())
    fireEvent.click(screen.getByRole('button', { name: /sign out/i }))
    expect(toastError).toHaveBeenCalledOnce()
    expect(navigate).not.toHaveBeenCalled()
  })

  it('tells a view-only member how to get their access back', () => {
    const text = 'Set up 2FA or a passkey to make changes.'
    canInvite.value = true
    const { unmount } = renderLayout(new QueryClient())
    expect(screen.queryByText(text)).toBeNull()
    unmount()

    viewOnly.value = true
    renderLayout(new QueryClient())
    expect(screen.getByText(text)).toBeTruthy()
    expect(
      screen.getByRole('link', { name: 'Go to your account' })
    ).toBeTruthy()
    // the page stays open to read
    expect(screen.getByRole('link', { name: 'Members' })).toBeTruthy()
  })

  it('names the community and counts players from the live cache', async () => {
    const client = new QueryClient()
    client.setQueryData(['live-servers'], {
      s1: {
        status: { state: 'online', lastError: null },
        info: { players: 7 },
      },
    })
    renderLayout(client)
    expect(await screen.findByText('7 online')).toBeTruthy()
    expect(screen.getAllByText('Brazen').length).toBeGreaterThan(0)
  })

  it('puts the server in scope and its page in the top bar', async () => {
    params.value = { serverId: 's1' }
    renderLayout(new QueryClient())
    expect((await screen.findAllByText('Brazen EU1')).length).toBe(2)
    expect(screen.getAllByText('Logs').length).toBe(2)
  })
})
