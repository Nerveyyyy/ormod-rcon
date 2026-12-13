import { describe, expect, it } from 'vitest'
import { isDue, jitterOf } from '../../src/rcon/watch.js'

const MINUTE = 60_000
const STEAM = '76561198000000123'

describe('jitterOf', () => {
  it('is stable for a player and stays under a fifth of the interval', () => {
    const interval = 15 * MINUTE
    expect(jitterOf(STEAM, interval)).toBe(jitterOf(STEAM, interval))
    for (const id of [STEAM, '76561198000000124', '76561198999999999']) {
      expect(jitterOf(id, interval)).toBeGreaterThanOrEqual(0)
      expect(jitterOf(id, interval)).toBeLessThan(interval / 5)
    }
  })

  it('differs between players', () => {
    const jitters = new Set(
      ['76561198000000101', '76561198000000202', '76561198000000303'].map(
        (id) => {
          return jitterOf(id, 15 * MINUTE)
        }
      )
    )
    expect(jitters.size).toBe(3)
  })
})

describe('isDue', () => {
  const now = 1_000_000_000

  it('is due without a previous poll', () => {
    expect(isDue(now, null, 15 * MINUTE, STEAM)).toBe(true)
  })

  it('waits for the interval plus the jitter', () => {
    const interval = 15 * MINUTE
    const due = now + interval + jitterOf(STEAM, interval)
    expect(isDue(due - 1, now, interval, STEAM)).toBe(false)
    expect(isDue(due, now, interval, STEAM)).toBe(true)
  })
})
