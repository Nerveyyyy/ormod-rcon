import type { HeatResponse } from '@ormod/api/schemas/heat'
import { describe, expect, it } from 'vitest'
import type { Heat, HeatKind } from '@/features/map/heat'
import {
  heatAt,
  heatText,
  heatValue,
  openHeat,
  reasonLines,
} from '@/features/map/heat'
import { heatSpan } from '@/features/map/queries'

const COLS = 40
const CELL = 20
const HALF = (COLS * CELL) / 2

const squareAt = (x: number, z: number): number => {
  return Math.floor((z + HALF) / CELL) * COLS + Math.floor((x + HALF) / CELL)
}

const heatOf = (
  kind: HeatKind,
  points: [x: number, z: number, value: number][],
  reasons: HeatResponse['reasons'] = []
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
    hidden: null,
    reasons,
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

  it('adds up time in the 3 by 3 squares around a point', () => {
    expect(heatAt(heatOf('time', points), 5, 15)).toBe(6)
  })

  it('adds up deaths in the 5 by 5 squares, the glow reaches further', () => {
    expect(heatAt(heatOf('deaths', points), 5, 15)).toBe(13)
    // three squares away is out
    expect(heatAt(heatOf('deaths', [[70, 10, 4]]), 5, 15)).toBe(0)
    expect(heatAt(heatOf('deaths', [[50, 50, 4]]), 5, 15)).toBe(4)
  })

  it('takes the largest of them for visitors', () => {
    expect(heatAt(heatOf('visitors', points), 5, 15)).toBe(3)
  })

  it('does not reach around the edge', () => {
    const heat = heatOf('deaths', [[-HALF, 10, 4]])
    expect(heatAt(heat, HALF - 1, 10)).toBe(0)
    expect(heatAt(heat, -HALF, 10)).toBe(4)
    expect(heatAt(heat, -HALF + 2 * CELL, 10)).toBe(4)
    expect(heatAt(heat, -HALF + 3 * CELL, 10)).toBe(0)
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

describe('reasonLines', () => {
  const reason = (
    x: number,
    z: number,
    by: 'machine' | 'world' | 'player' | 'self',
    what: string,
    count: number
  ): HeatResponse['reasons'][number] => {
    return { cell: squareAt(x, z), by, what, count }
  }

  it('adds the squares around the pointer up, most first', () => {
    const heat = heatOf(
      'deaths',
      [
        [10, 10, 5],
        [50, 10, 2],
        [10, 10 + 5 * CELL, 9],
      ],
      [
        reason(10, 10, 'machine', 'hunter', 3),
        reason(50, 10, 'machine', 'hunter', 1),
        reason(10, 10, 'world', 'Fall', 1),
        reason(50, 10, 'player', 'mp5_ref', 1),
        reason(10, 10, 'self', 'Suicide', 1),
        reason(10, 10 + 5 * CELL, 'world', 'Fall', 9),
      ]
    )
    expect(reasonLines(heat, 5, 15, undefined)).toEqual([
      '4 Hunter',
      '1 Fall',
      '1 Suicide',
      '1 Player, MP5',
    ])
  })

  it('names a kill by a player without a weapon', () => {
    const heat = heatOf(
      'deaths',
      [[10, 10, 1]],
      [reason(10, 10, 'player', '', 1)]
    )
    expect(reasonLines(heat, 5, 15, undefined)).toEqual(['1 Player'])
  })

  it('cuts at 6 lines and counts the deaths of the rest', () => {
    const names = ['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h']
    const heat = heatOf(
      'deaths',
      [[10, 10, 36]],
      names.map((name, i) => {
        return reason(10, 10, 'world', name, 8 - i)
      })
    )
    const lines = reasonLines(heat, 5, 15, undefined)
    expect(lines).toHaveLength(7)
    expect(lines[0]).toBe('8 a')
    expect(lines[5]).toBe('3 f')
    expect(lines[6]).toBe('and 3 more')
  })

  it('keeps the reasons of the picked category', () => {
    const heat = heatOf(
      'deaths',
      [[10, 10, 4]],
      [
        reason(10, 10, 'machine', 'hunter', 3),
        reason(10, 10, 'world', 'Fall', 1),
      ]
    )
    expect(reasonLines(heat, 5, 15, 'world')).toEqual(['1 Fall'])
  })
})

const at = (local: string): number => {
  return new Date(local).getTime()
}
const preset = { range: '30d', start: undefined, end: undefined } as const
const NOW = at('2026-12-27T15:03:20')

describe('heatSpan', () => {
  it('rounds a preset down to 5 minutes', () => {
    const span = heatSpan(preset, NOW)
    expect(span.to).toBe(at('2026-12-27T15:00'))
    expect(span.to - span.from).toBe(30 * 24 * 3_600_000)
    expect(heatSpan(preset, NOW + 60_000)).toEqual(span)
  })

  it('takes local days, the last one whole', () => {
    expect(
      heatSpan({ ...preset, start: '2026-12-01', end: '2026-12-07' }, NOW)
    ).toEqual({ from: at('2026-12-01T00:00'), to: at('2026-12-08T00:00') })
  })

  it('stops at now when the range ends today', () => {
    expect(
      heatSpan({ ...preset, start: '2026-12-27', end: '2026-12-27' }, NOW)
    ).toEqual({ from: at('2026-12-27T00:00'), to: at('2026-12-27T15:00') })
  })

  it('is not empty in the first minutes of a day', () => {
    const now = at('2026-12-27T00:02')
    expect(
      heatSpan({ ...preset, start: '2026-12-27', end: '2026-12-27' }, now)
    ).toEqual({ from: at('2026-12-27T00:00'), to: now })
  })
})
