import { describe, expect, it } from 'vitest'
import { plot } from '@/components/ui/line-chart'
import { shortSteamId } from '@/components/ui/steam-id'
import { frameHealth } from '@/features/servers/frame-health'
import { worstPer } from '@/features/servers/worst-frame'

describe('shortSteamId', () => {
  it('keeps the first four and last five digits', () => {
    expect(shortSteamId('76561198012373595')).toBe('7656…73595')
  })

  it('leaves a short id alone', () => {
    expect(shortSteamId('12345')).toBe('12345')
  })
})

describe('frameHealth', () => {
  it('rates the frame time against the target fps budget', () => {
    expect(frameHealth(8.33, 120)).toBe('ok')
    expect(frameHealth(11, 120)).toBe('watch')
    expect(frameHealth(20, 120)).toBe('bad')
  })
})

describe('plot', () => {
  it('spreads points over time and scales values from the bottom', () => {
    expect(
      plot(
        [
          [1000, 0],
          [2000, 50],
          [3000, 100],
        ],
        100
      )
    ).toEqual([
      { x: 0, y: 100 },
      { x: 50, y: 50 },
      { x: 100, y: 0 },
    ])
  })

  it('places values by ratio on a log scale and keeps low ones on the floor', () => {
    const coords = plot(
      [
        [0, 1],
        [1, 10],
        [2, 100],
        [3, 1000],
      ],
      1000,
      10
    )
    expect(
      coords.map(({ y }) => {
        return Math.round(y)
      })
    ).toEqual([100, 100, 50, 0])
  })
})

describe('worstPer', () => {
  it('keeps the highest value of each bucket', () => {
    expect(
      worstPer(
        [
          [0, 8],
          [60, 90],
          [100, 9],
          [160, 8],
        ],
        100
      )
    ).toEqual([
      [0, 90],
      [100, 9],
    ])
  })
})
