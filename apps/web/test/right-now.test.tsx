import { cleanup, render, screen } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { RightNow } from '@/features/players/profile/right-now'
import { api } from '@/lib/api'
import { wrap } from './helpers/wrap'

vi.mock('@/lib/api', async (original) => {
  return { ...(await original<object>()), api: vi.fn() }
})

const DATA = {
  steamId: '76561198000000001',
  displayName: 'Rook',
  location: { x: 1, y: 2, z: 3 },
  health: 180,
  isDead: false,
  xp: 0,
  money: 0,
  temperature: 36,
  food: 50,
  maxFood: 100,
  water: 60,
  maxWater: 100,
  skills: [],
  blueprints: [],
}

const renderWith = (settings: () => Promise<unknown>): void => {
  vi.mocked(api).mockImplementation((path) => {
    if (path.endsWith('/settings')) return settings()
    return Promise.resolve({
      items: [
        {
          id: 'a',
          kind: 'data',
          createdAt: '2026-12-15T10:00:00.000Z',
          polled: false,
          data: DATA,
        },
      ],
      nextCursor: null,
    })
  })
  render(
    wrap(
      <RightNow
        scope={{
          steamId: DATA.steamId,
          serverId: 's1',
          online: false,
          servers: [{ id: 's1', name: 'Alpha' }],
          onServerChange: () => {},
        }}
      />
    )
  )
}

afterEach(cleanup)

describe('RightNow', () => {
  it('takes the maximum health from the server settings', async () => {
    renderWith(() => {
      return Promise.resolve({ PlayerMaxHealth: 250 })
    })
    expect(await screen.findByText('/ 250')).toBeTruthy()
  })

  it('falls back to 100 when the server cannot answer', async () => {
    renderWith(() => {
      return Promise.reject(new Error('offline'))
    })
    expect((await screen.findByText('180')).textContent).toBe('180 / 100')
  })
})
