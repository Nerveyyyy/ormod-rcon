import { describe, expect, it } from 'vitest'
import { playersSearch, playersSearchDefaults } from '@/features/players/search'

describe('playersSearch', () => {
  it('defaults to last seen, newest first, no filters', () => {
    expect(playersSearch.parse({})).toEqual({
      sort: 'lastSeenAt',
      order: 'desc',
      q: '',
      flag: [],
    })
  })

  it('matches the defaults stripped from the URL', () => {
    expect(playersSearch.parse({})).toMatchObject(playersSearchDefaults)
  })

  it('reads one flag or several, drops unknown ones and repeats', () => {
    expect(playersSearch.parse({ flag: 'vpn' }).flag).toEqual(['vpn'])
    expect(
      playersSearch.parse({ flag: ['vpn', 'bogus', 'watched', 'vpn'] }).flag
    ).toEqual(['vpn', 'watched'])
    expect(playersSearch.parse({ flag: 42 }).flag).toEqual([])
  })

  it('keeps online and a server, and drops bad values', () => {
    expect(
      playersSearch.parse({ online: true, serverId: 'abc' })
    ).toMatchObject({ online: true, serverId: 'abc' })
    expect(playersSearch.parse({ online: 'maybe' }).online).toBeUndefined()
  })

  it('falls back for a bad sort or order', () => {
    const parsed = playersSearch.parse({ sort: 'ip', order: 'up' })
    expect(parsed.sort).toBe('lastSeenAt')
    expect(parsed.order).toBe('desc')
  })
})
