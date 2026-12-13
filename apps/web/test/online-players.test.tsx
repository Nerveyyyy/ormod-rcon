import { render, screen } from '@testing-library/react'
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { wrap } from './helpers/wrap'

const allowed = vi.hoisted(() => {
  return { value: false }
})

vi.mock('@/features/auth/permissions', () => {
  return {
    useServerCan: (): boolean => {
      return allowed.value
    },
  }
})

vi.mock('@tanstack/react-router', () => {
  return {
    useNavigate: (): (() => void) => {
      return vi.fn()
    },
    Link: ({ children }: { children: React.ReactNode }): React.ReactNode => {
      return <a href="/x">{children}</a>
    },
  }
})

vi.mock('@/lib/api', async (importOriginal) => {
  return {
    ...(await importOriginal<typeof import('@/lib/api')>()),
    api: (): Promise<unknown> => {
      return Promise.resolve({
        items: [
          {
            steamId: '76561198000000001',
            name: 'Kestrel',
            ip: null,
            joinedAt: '2026-12-13T10:00:00.000Z',
          },
        ],
      })
    },
  }
})

import { OnlinePlayers } from '@/features/servers/overview/online-players'

describe('OnlinePlayers', () => {
  beforeEach(() => {
    allowed.value = false
  })

  it('gives a member no row actions', async () => {
    render(wrap(<OnlinePlayers serverId="s1" connected />))
    expect(await screen.findByText('Kestrel')).toBeTruthy()
    expect(screen.queryByRole('button', { name: /Kestrel/ })).toBeNull()
  })

  it('gives an operator a menu per player', async () => {
    allowed.value = true
    render(wrap(<OnlinePlayers serverId="s1" connected />))
    expect(await screen.findByRole('button', { name: /Kestrel/ })).toBeTruthy()
  })
})
