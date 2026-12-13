import { describe, expect, it } from 'vitest'
import { bansSearch, bansSearchDefaults } from '@/features/bans/search'

describe('bansSearch', () => {
  it('defaults to newest first, no filters', () => {
    expect(bansSearch.parse({})).toEqual({
      sort: 'createdAt',
      order: 'desc',
      q: '',
    })
  })

  it('matches the defaults stripped from the URL', () => {
    expect(bansSearch.parse({})).toMatchObject(bansSearchDefaults)
  })

  it('keeps the filters and drops bad values', () => {
    expect(
      bansSearch.parse({
        active: false,
        source: 'game',
        serverId: 'abc',
        steamId: '76561198012373595',
      })
    ).toMatchObject({ active: false, source: 'game', serverId: 'abc' })
    const bad = bansSearch.parse({
      active: 'maybe',
      source: 'web',
      order: 'up',
    })
    expect(bad.active).toBeUndefined()
    expect(bad.source).toBeUndefined()
    expect(bad.order).toBe('desc')
  })
})
