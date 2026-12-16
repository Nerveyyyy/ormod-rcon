import { describe, expect, it } from 'vitest'
import { parseSteamIds, serversSummary } from '@/features/members/game-admins'

const ALEX = '76561198000000101'
const BLAIR = '76561198000000102'

describe('parseSteamIds', () => {
  it('splits on spaces, commas and new lines and keeps each id once', () => {
    expect(parseSteamIds(`${ALEX}, ${BLAIR}\n${ALEX}\t `)).toEqual({
      ids: [ALEX, BLAIR],
      invalid: [],
    })
  })

  it('names the entries that are not Steam IDs', () => {
    expect(parseSteamIds(`${ALEX} 1234 alex`)).toEqual({
      ids: [ALEX],
      invalid: ['1234', 'alex'],
    })
  })

  it('reads empty text as nothing', () => {
    expect(parseSteamIds(' \n, ')).toEqual({ ids: [], invalid: [] })
  })
})

describe('serversSummary', () => {
  const person = (
    permission: 'admin' | 'operator' | null,
    servers: { serverId: string; permission: 'admin' | 'operator' }[]
  ) => {
    return { steamId: ALEX, name: null, permission, servers }
  }

  it('reads all when every connected server has the saved level', () => {
    const admin = person('admin', [
      { serverId: 'a', permission: 'admin' },
      { serverId: 'b', permission: 'admin' },
    ])
    expect(serversSummary(admin, ['a', 'b'])).toEqual({
      text: 'All 2',
      missing: [],
    })
  })

  it('counts a server at another level or without the person as differing', () => {
    const admin = person('admin', [
      { serverId: 'a', permission: 'admin' },
      { serverId: 'b', permission: 'operator' },
    ])
    expect(serversSummary(admin, ['a', 'b', 'c'])).toEqual({
      text: '1 of 3',
      missing: ['b', 'c'],
    })
  })

  it('counts a person who is not saved on every server they are listed on', () => {
    const admin = person(null, [{ serverId: 'a', permission: 'operator' }])
    expect(serversSummary(admin, ['a', 'b'])).toEqual({
      text: '1 of 2',
      missing: ['b'],
    })
  })

  it('says so when no server is connected', () => {
    expect(serversSummary(person('admin', []), []).text).toBe('None connected')
  })
})
