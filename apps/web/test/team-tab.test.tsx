import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { TeamTab } from '@/features/players/profile/team'
import { api } from '@/lib/api'
import { wrap } from './helpers/wrap'

vi.mock('@/lib/api', async (original) => {
  return { ...(await original<object>()), api: vi.fn() }
})

vi.mock('@tanstack/react-router', () => {
  return {
    Link: ({ children }: { children: React.ReactNode }) => {
      return <a href="/">{children}</a>
    },
  }
})

const scope = {
  steamId: 'me',
  serverId: 's1',
  online: false,
  servers: [{ id: 's1', name: 'Alpha' }],
  onServerChange: () => {},
}

const at = '2026-12-03T10:00:00.000Z'

const renderWith = (items: unknown[], nextCursor: string | null = null) => {
  vi.mocked(api).mockImplementation((path) => {
    if (path.includes('/teams')) return Promise.resolve({ items, nextCursor })
    return Promise.reject(new Error('unexpected'))
  })
  render(wrap(<TeamTab scope={scope} />))
}

afterEach(cleanup)

describe('TeamTab', () => {
  it('says so when the player never was in a team', async () => {
    renderWith([])
    expect(await screen.findByText('Not in a team yet.')).toBeTruthy()
  })

  it('shows a past team with its teammates and how it ended', async () => {
    renderWith([
      {
        id: 't1',
        teamId: 't1',
        leaderSteamId: 'a',
        joinedAt: '2026-12-01T10:00:00.000Z',
        leftAt: at,
        disbandedAt: at,
        inferred: true,
        members: [
          {
            id: 'm1',
            steamId: 'me',
            name: 'Me',
            joinedAt: at,
            leftAt: at,
            inferred: false,
          },
          {
            id: 'm2',
            steamId: 'a',
            name: 'Anna',
            joinedAt: at,
            leftAt: at,
            inferred: false,
          },
        ],
      },
    ])
    expect(await screen.findByText('Not in a team now.')).toBeTruthy()
    expect(screen.getByText('Anna')).toBeTruthy()
    expect(screen.getByText('Leader')).toBeTruthy()
    expect(screen.getByText('Team disbanded')).toBeTruthy()
    expect(screen.getByText('Time estimated')).toBeTruthy()
    expect(screen.queryByText('Me')).toBeNull()
  })
})
