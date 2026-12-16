import type { HeatResponse } from '@ormod/api/schemas/heat'
import { describe, expect, it } from 'vitest'
import type { Heat, HeatKind } from '@/features/map/heat'
import { heatAt, heatText, heatValue, openHeat } from '@/features/map/heat'

const COLS = 40
const CELL = 20
const HALF = (COLS * CELL) / 2

const squareAt = (x: number, z: number): number => {
  return Math.floor((z + HALF) / CELL) * COLS + Math.floor((x + HALF) / CELL)
}

const heatOf = (
  kind: HeatKind,
  points: [x: number, z: number, value: number][]
): Heat => {
  const answer: HeatResponse = {
    seed: '42',
    servers: 1,
    every: 1,
    cell: CELL,
    cols: COLS,
    cells: points.map(([x, z]) => {
      return squareAt(x, z)
    }),
    values: points.map(([, , value]) => {
      return value
    }),
    total: 0,
    places: [],
  }
  return openHeat(answer, kind)
}

describe('openHeat', () => {
  it.each(['deaths', 'visitors', 'time'] as const)(
    'glows around the square the %s are in',
    (kind) => {
      // the middle of a square in the south-east
      const at = { x: 130, z: -90 }
      const { picture } = heatOf(kind, [[at.x, at.z, 3]])
      const size = Math.sqrt(picture.length)
      let sum = 0
      let x = 0
      let z = 0
      picture.forEach((light, i) => {
        sum += light
        x += light * (((i % size) + 0.5) / size)
        z += light * ((Math.floor(i / size) + 0.5) / size)
      })
      expect((x / sum - 0.5) * COLS * CELL).toBeCloseTo(at.x)
      expect((z / sum - 0.5) * COLS * CELL).toBeCloseTo(at.z)
    }
  )

  it('is dark where nothing happened', () => {
    const { picture } = heatOf('deaths', [])
    expect(Math.max(...picture)).toBe(0)
  })
})

describe('heatAt', () => {
  const points: [number, number, number][] = [
    [10, 10, 2],
    [30, 30, 3],
    [-10, 10, 1],
    // two squares away from the first
    [50, 10, 7],
  ]

  it('adds up deaths and time in the 3 by 3 squares around a point', () => {
    expect(heatAt(heatOf('deaths', points), 5, 15)).toBe(6)
    expect(heatAt(heatOf('time', points), 5, 15)).toBe(6)
  })

  it('takes the largest of them for visitors', () => {
    expect(heatAt(heatOf('visitors', points), 5, 15)).toBe(3)
  })

  it('does not reach around the edge', () => {
    const heat = heatOf('deaths', [[-HALF, 10, 4]])
    expect(heatAt(heat, HALF - 1, 10)).toBe(0)
    expect(heatAt(heat, -HALF, 10)).toBe(4)
  })
})

describe('heatValue', () => {
  it('formats each kind', () => {
    expect(heatValue('deaths', 1_234)).toBe('1,234')
    expect(heatValue('visitors', 106)).toBe('106')
    expect(heatValue('time', 21_960)).toBe('6.1 h')
  })

  it('counts short times in minutes and drops the decimal of long ones', () => {
    expect(heatValue('time', 20)).toBe('1 min')
    expect(heatValue('time', 89 * 60)).toBe('89 min')
    expect(heatValue('time', 1_724_400)).toBe('479 h')
  })
})

describe('heatText', () => {
  it('says what was counted', () => {
    expect(heatText('deaths', 1)).toBe('1 death')
    expect(heatText('visitors', 1_500)).toBe('1,500 players')
    expect(heatText('time', 7_200)).toBe('2.0 h spent')
  })
})
