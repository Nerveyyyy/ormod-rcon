import { describe, expect, it } from 'vitest'
import { serverState, sortServers } from '@/features/servers/order'

type State = 'online' | 'connecting' | 'retrying' | 'auth_failed' | 'disabled'

const server = (id: string, name: string, state: State) => {
  return { id, name, status: { state } }
}

const names = (list: { name: string }[]): string[] => {
  return list.map((item) => {
    return item.name
  })
}

describe('sortServers', () => {
  it('puts online first, then unreachable, then disabled', () => {
    const sorted = sortServers(
      [
        server('1', 'A', 'disabled'),
        server('2', 'B', 'retrying'),
        server('3', 'C', 'online'),
        server('4', 'D', 'auth_failed'),
        server('5', 'E', 'connecting'),
      ],
      {}
    )
    expect(names(sorted)).toEqual(['C', 'B', 'D', 'E', 'A'])
  })

  it('orders names with numbers inside a group', () => {
    const sorted = sortServers(
      [
        server('1', 'EU10', 'online'),
        server('2', 'EU2', 'online'),
        server('3', 'EU1', 'online'),
      ],
      {}
    )
    expect(names(sorted)).toEqual(['EU1', 'EU2', 'EU10'])
  })

  it('reads the live state before the stored one', () => {
    const list = [server('1', 'A', 'online'), server('2', 'B', 'disabled')]
    expect(serverState(list[1] as never, { '2': 'online' })).toBe('online')
    expect(
      names(sortServers(list, { '1': 'retrying', '2': 'online' }))
    ).toEqual(['B', 'A'])
  })

  it('leaves the input untouched', () => {
    const list = [server('1', 'B', 'online'), server('2', 'A', 'online')]
    sortServers(list, {})
    expect(names(list)).toEqual(['B', 'A'])
  })
})
