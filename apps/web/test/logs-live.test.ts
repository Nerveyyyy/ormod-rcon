import { describe, expect, it } from 'vitest'
import { passesFilters, prependRow } from '@/features/servers/logs/live'
import type {
  ChatRow,
  DeathRow,
  LogPages,
} from '@/features/servers/logs/queries'

const chat = (id: string, steamId = '76561198000000001'): ChatRow => {
  return {
    id,
    serverId: 's',
    occurredAt: '2026-12-13T10:00:00.000Z',
    eventId: id,
    steamId,
    name: 'Kestrel',
    channel: 'Global',
    message: 'Water tower is clear',
  }
}

const pages = (...ids: string[][]): LogPages<ChatRow> => {
  return {
    pages: ids.map((page) => {
      return {
        items: page.map((id) => {
          return chat(id)
        }),
        nextCursor: null,
      }
    }),
    pageParams: ids.map(() => {
      return undefined
    }),
  }
}

describe('prependRow', () => {
  it('puts a new row first on the first page', () => {
    const next = prependRow(pages(['b'], ['a']), chat('c'))
    expect(
      next?.pages[0]?.items.map((row) => {
        return row.id
      })
    ).toEqual(['c', 'b'])
    expect(next?.pages[1]?.items).toHaveLength(1)
  })

  it('skips a row any page already holds', () => {
    const data = pages(['b'], ['a'])
    expect(prependRow(data, chat('a'))).toBe(data)
  })

  it('leaves a list that has not loaded alone', () => {
    expect(prependRow(undefined, chat('a'))).toBeUndefined()
  })
})

describe('passesFilters', () => {
  it('matches chat by Steam ID and by message text without case', () => {
    const row = chat('a')
    expect(passesFilters('chat', {}, row)).toBe(true)
    expect(passesFilters('chat', { steamId: '76561198000000002' }, row)).toBe(
      false
    )
    expect(passesFilters('chat', { q: 'WATER' }, row)).toBe(true)
    expect(passesFilters('chat', { q: 'ammo' }, row)).toBe(false)
  })

  it('matches a death by victim or killer', () => {
    const death = {
      id: 'd',
      steamId: '76561198000000001',
      killerSteamId: '76561198000000002',
    } as DeathRow
    expect(
      passesFilters('deaths', { steamId: '76561198000000002' }, death)
    ).toBe(true)
    expect(
      passesFilters('deaths', { steamId: '76561198000000003' }, death)
    ).toBe(false)
  })
})
