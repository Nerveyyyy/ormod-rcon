import type { Ban } from '@ormod/api/schemas/bans'
import { describe, expect, it } from 'vitest'
import { serversSummary } from '@/features/bans/servers-summary'

const entry = (serverId: string, status: 'active' | 'lifted') => {
  return { serverId, status } as Ban['servers'][number]
}
const name = (id: string): string => {
  return `Server ${id}`
}

describe('serversSummary', () => {
  it('names a ban on one server', () => {
    expect(
      serversSummary(
        { scope: 'servers', servers: [entry('a', 'active')] },
        name
      )
    ).toBe('Server a')
  })

  it('says all servers for an active ban on every server', () => {
    expect(
      serversSummary(
        { scope: 'all', servers: [entry('a', 'active'), entry('b', 'active')] },
        name
      )
    ).toBe('All servers')
  })

  it('counts chosen servers', () => {
    expect(
      serversSummary(
        {
          scope: 'servers',
          servers: [entry('a', 'active'), entry('b', 'active')],
        },
        name
      )
    ).toBe('2 servers')
  })

  it('counts the active servers when some are lifted', () => {
    expect(
      serversSummary(
        {
          scope: 'all',
          servers: [
            entry('a', 'active'),
            entry('b', 'lifted'),
            entry('c', 'active'),
          ],
        },
        name
      )
    ).toBe('2 of 3 servers active')
  })
})
