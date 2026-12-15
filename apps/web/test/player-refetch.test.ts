import { describe, expect, it } from 'vitest'
import { playerQueryOptions } from '@/features/players/queries'

describe('playerQueryOptions', () => {
  const interval = (info: object | null, dataUpdateCount: number) => {
    const { refetchInterval } = playerQueryOptions('76561198000000001')
    if (typeof refetchInterval !== 'function') throw new Error('not a function')
    return refetchInterval({
      state: { data: { ips: [{ info }] }, dataUpdateCount },
    } as never)
  }

  it('asks again until the newest address is looked up', () => {
    expect(interval(null, 1)).toBe(5_000)
    expect(interval({ country: 'Norway' }, 1)).toBe(false)
  })

  it('gives up after a while', () => {
    expect(interval(null, 12)).toBe(false)
  })
})
