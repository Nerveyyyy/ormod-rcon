import type { MapFile } from '@ormod/api/schemas/maps'
import { describe, expect, it } from 'vitest'
import { GRID_WORLD, openMap, placeAt } from '@/features/map/world'

const base64 = (values: Int16Array | Uint8Array): string => {
  const bytes = new Uint8Array(values.buffer)
  return btoa(String.fromCharCode(...bytes))
}

// 3 by 3 heights, 100 m apart around the middle: 10, 20, 30 m in every row
const file: MapFile = {
  format: 1,
  seed: '42',
  gameVersion: '1.0.0',
  limit: 100,
  water: 0,
  half: 100,
  step: 100,
  cols: 3,
  heights: base64(
    new Int16Array([100, 100, 100, -200, 100, 100, -200, 100, 100])
  ),
  ground: {
    step: 100,
    cols: 3,
    colors: [
      '#000000',
      '#640000',
      '#ffffff',
      '#000000',
      '#000000',
      '#000000',
      '#000000',
      '#000000',
    ],
    // the first column is colour 1, the last one the same under full snow
    cells: base64(new Uint8Array([1, 1, 249, 1, 1, 249, 1, 1, 249])),
    trees: base64(new Uint8Array([0, 63, 63, 0, 63, 63, 0, 63, 63])),
  },
  towns: [{ name: 'Alder', x: 50, z: 50, size: 100 }],
  roads: [
    {
      type: 'rural',
      points: [
        [-100, 0],
        [100, 0],
      ],
    },
  ],
  plots: [{ name: 'Farm', x: 60, z: 60, outline: [], buildings: [] }],
}

describe('openMap', () => {
  const world = openMap(file)

  it('adds the height differences up, in tenths of a metre', () => {
    expect(world.heightAt(-100, -100)).toBeCloseTo(10)
    expect(world.heightAt(0, 0)).toBeCloseTo(20)
    expect(world.heightAt(100, 100)).toBeCloseTo(30, 1)
  })

  it('blends between points and holds the edge outside them', () => {
    expect(world.heightAt(-50, 0)).toBeCloseTo(15)
    expect(world.heightAt(-500, 0)).toBeCloseTo(10)
  })

  it('reads the ground colour, its snow and the trees', () => {
    expect(world.groundAt(-100, 0)).toEqual([100, 0, 0, 0])
    const [red, , , snow] = world.groundAt(100, 0)
    expect(red).toBeCloseTo(255, 0)
    expect(snow).toBeCloseTo(1, 2)
    expect(world.treesAt(-50, 0)).toBeCloseTo(0.5)
  })
})

describe('placeAt', () => {
  const world = openMap(file)

  it('names the place and the town around it', () => {
    expect(placeAt(world, 60, 60)).toBe('Farm, Alder')
  })

  it('falls back to the town, then to wilderness', () => {
    expect(placeAt(world, -40, -40)).toBe('Near Alder')
    expect(placeAt(world, -900, -900)).toBe('Wilderness')
  })

  it('gives coordinates without a map', () => {
    expect(placeAt(GRID_WORLD, 12.4, -80.6)).toBe('X 12  Z -81')
  })
})
