import { describe, expect, it } from 'vitest'
import {
  parseCoordinate,
  splitPastedCoordinates,
} from '@/features/servers/coordinates'

describe('parseCoordinate', () => {
  it('reads decimals and negatives', () => {
    expect(parseCoordinate('123.4')).toBe(123.4)
    expect(parseCoordinate(' -89 ')).toBe(-89)
    expect(parseCoordinate('.5')).toBe(0.5)
  })

  it('rejects text, empty values and numbers past 100000', () => {
    expect(parseCoordinate('')).toBeNull()
    expect(parseCoordinate('12a')).toBeNull()
    expect(parseCoordinate('1e3')).toBeNull()
    expect(parseCoordinate('100001')).toBeNull()
    expect(parseCoordinate('-100000')).toBe(-100_000)
  })
})

describe('splitPastedCoordinates', () => {
  it('splits three numbers on commas, spaces or both', () => {
    const expected = { x: '123.4', y: '56.7', z: '-89' }
    expect(splitPastedCoordinates('123.4, 56.7, -89')).toEqual(expected)
    expect(splitPastedCoordinates('123.4 56.7 -89')).toEqual(expected)
    expect(splitPastedCoordinates('123.4,56.7,-89')).toEqual(expected)
  })

  it('puts two numbers in X and Z', () => {
    expect(splitPastedCoordinates('10, 20')).toEqual({
      x: '10',
      y: '',
      z: '20',
    })
  })

  it('ignores a paste that is not 2 or 3 numbers', () => {
    expect(splitPastedCoordinates('10')).toBeNull()
    expect(splitPastedCoordinates('1 2 3 4')).toBeNull()
    expect(splitPastedCoordinates('a, b')).toBeNull()
  })
})
