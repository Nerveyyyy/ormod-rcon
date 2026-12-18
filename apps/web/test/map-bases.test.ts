import { describe, expect, it } from 'vitest'
import type { ServerBase } from '@/features/map/bases'
import { baseState } from '@/features/map/bases'

const base = (steamIds: string[]): ServerBase => {
  return {
    id: 'b',
    gameBaseId: 1,
    x: 0,
    y: 0,
    z: 0,
    poi: false,
    active: true,
    teamAllowed: false,
    authorized: steamIds.map((steamId) => {
      return { steamId, name: null, owner: false, authorizedAt: '' }
    }),
  }
}

describe('baseState', () => {
  it('leaves every base plain without a chosen player', () => {
    expect(baseState(base(['1']), undefined)).toBe('plain')
  })

  it('marks the bases of the chosen player and dims the rest', () => {
    expect(baseState(base(['1', '2']), '2')).toBe('mine')
    expect(baseState(base(['1']), '2')).toBe('other')
  })
})
