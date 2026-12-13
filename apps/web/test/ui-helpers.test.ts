import { describe, expect, it } from 'vitest'
import { plot } from '@/components/ui/line-chart'
import { shortSteamId } from '@/components/ui/steam-id'
import { frameHealth } from '@/features/servers/frame-health'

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
})
