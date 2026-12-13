import { describe, expect, it } from 'vitest'
import { frameSamples } from '../../src/rcon/timeseries.js'

describe('frameSamples', () => {
  it('stamps each frame at its end and stores milliseconds', () => {
    expect(frameSamples(1_000, [8333, 8333, 8334])).toEqual([
      [1_008, 8.333],
      [1_016, 8.333],
      [1_025, 8.334],
    ])
  })

  it('sums to the second the game sent them for', () => {
    const frames = Array.from({ length: 120 }, () => {
      return 8333
    })
    const samples = frameSamples(5_000, frames)
    expect(samples).toHaveLength(120)
    expect(samples.at(-1)?.[0]).toBe(5_999)
  })

  it('returns nothing for an empty list', () => {
    expect(frameSamples(1_000, [])).toEqual([])
  })
})
