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

vi.mock('@/features/auth/permissions', () => {
  return {
    useCan: (): boolean => {
      return canInvite.value
    },
    canInRoute: vi.fn(),
  }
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
      onClick,
    }: {
      children: React.ReactNode
      onClick?: () => void
    }): React.ReactNode => {
      return (
        <a href="/x" onClick={onClick}>
          {children}
        </a>
      )
    },
    useNavigate: (): typeof navigate => {
      return navigate
    },
  }
})

import { DashboardShell } from '@/components/layout/dashboard-shell'
import { Route } from '@/routes/_app'

describe('DashboardShell', () => {
  beforeEach(() => {
    canInvite.value = false
  })

  it('shows the Members link only when the role can invite', () => {
    const { unmount } = render(
      <DashboardShell onSignOut={vi.fn()}>body</DashboardShell>
    )
    expect(screen.queryByRole('link', { name: 'Members' })).toBeNull()
    unmount()
    canInvite.value = true
    render(<DashboardShell onSignOut={vi.fn()}>body</DashboardShell>)
    expect(screen.getByRole('link', { name: 'Members' })).toBeTruthy()
  })

  it('calls onSignOut when the button is clicked', () => {
    const onSignOut = vi.fn()
    render(<DashboardShell onSignOut={onSignOut}>body</DashboardShell>)
    fireEvent.click(screen.getByRole('button', { name: /sign out/i }))
    expect(onSignOut).toHaveBeenCalledOnce()
  })

  it('has a skip link that targets the main landmark', () => {
    render(<DashboardShell onSignOut={vi.fn()}>body</DashboardShell>)
    const skip = screen.getByRole('link', { name: 'Skip to content' })
    expect(skip.getAttribute('href')).toBe('#main')
    expect(screen.getByRole('main').id).toBe('main')
  })

  it('labels the navigation', () => {
    render(<DashboardShell onSignOut={vi.fn()}>body</DashboardShell>)
    expect(screen.getByRole('navigation', { name: 'Main' })).toBeTruthy()
  })

  it('opens the menu, closes it on Escape and returns focus to the button', () => {
    render(<DashboardShell onSignOut={vi.fn()}>body</DashboardShell>)
    const menu = screen.getByRole('button', { name: 'Open menu' })
    expect(menu.getAttribute('aria-expanded')).toBe('false')
    expect(menu.getAttribute('aria-controls')).toBe('app-drawer')

    fireEvent.click(menu)
    expect(menu.getAttribute('aria-expanded')).toBe('true')

    fireEvent.keyDown(document, { key: 'Escape' })
    expect(menu.getAttribute('aria-expanded')).toBe('false')
    expect(document.activeElement).toBe(menu)
  })

  it('closes the menu when a nav link is clicked', () => {
    render(<DashboardShell onSignOut={vi.fn()}>body</DashboardShell>)
    const menu = screen.getByRole('button', { name: 'Open menu' })
    fireEvent.click(menu)
    fireEvent.click(screen.getByRole('link', { name: 'Servers' }))
    expect(menu.getAttribute('aria-expanded')).toBe('false')
  })

  it('disables the button when signingOut', () => {
    render(
      <DashboardShell onSignOut={vi.fn()} signingOut>
        body
      </DashboardShell>
    )
    expect(screen.getByRole('button', { name: /sign out/i })).toHaveProperty(
      'disabled',
      true
    )
  })
})

describe('AppLayout', () => {
  const AppLayout = Route.options.component as () => React.JSX.Element

  beforeEach(() => {
    vi.clearAllMocks()
    signOutFails.value = false
    signOutPending.value = false
    navigate.mockReset()
  })

  const renderLayout = (client: QueryClient): void => {
    render(
      <QueryClientProvider client={client}>
        <AppLayout />
      </QueryClientProvider>
    )
  }

  it('signs out, navigates to login, then clears the cache', async () => {
    const client = new QueryClient()
    client.setQueryData(['servers'], [])
    let clearedAtNavigate: boolean | undefined
    navigate.mockImplementation(() => {
      clearedAtNavigate = client.getQueryCache().getAll().length === 0
      return Promise.resolve()
    })
    renderLayout(client)
    fireEvent.click(screen.getByRole('button', { name: /sign out/i }))
    expect(signOut).toHaveBeenCalledOnce()
    await waitFor(() => {
      expect(client.getQueryCache().getAll()).toHaveLength(0)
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
})
