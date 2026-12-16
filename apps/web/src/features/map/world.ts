import type { MapFile } from '@ormod/api/schemas/maps'
import { m } from '@/paraglide/messages.js'

export type Rgb = [red: number, green: number, blue: number]
// and how much of it is snow, 0 to 1
type Ground = [...Rgb, snow: number]

// metres, x east, z north, heights up
export interface World
  extends Pick<MapFile, 'limit' | 'water' | 'towns' | 'roads' | 'plots'> {
  // stands in for a world without a map file
  grid: boolean
  heightAt: (x: number, z: number) => number
  groundAt: (x: number, z: number) => Ground
  // how thickly trees grow, 0 to 1
  treesAt: (x: number, z: number) => number
}

const bytes = (base64: string): Uint8Array<ArrayBuffer> => {
  return Uint8Array.from(atob(base64), (char) => {
    return char.charCodeAt(0)
  })
}

const rgb = (hex: string): Rgb => {
  const value = Number.parseInt(hex.slice(1), 16)
  return [value >> 16, (value >> 8) & 255, value & 255]
}

interface Sample {
  i: number
  fx: number
  fz: number
}

export const openMap = (file: MapFile): World => {
  const { half, ground } = file
  const deltas = new Int16Array(bytes(file.heights).buffer)
  const heights = new Float32Array(deltas.length)
  let height = 0
  for (let i = 0; i < deltas.length; i++) {
    height += deltas[i]!
    heights[i] = height / 10
  }
  const cells = bytes(ground.cells)
  const trees = bytes(ground.trees)

  const square = (cols: number, step: number, x: number, z: number): Sample => {
    const gx = Math.max(0, Math.min(cols - 1.001, (x + half) / step))
    const gz = Math.max(0, Math.min(cols - 1.001, (z + half) / step))
    const ix = Math.floor(gx)
    const iz = Math.floor(gz)
    return { i: iz * cols + ix, fx: gx - ix, fz: gz - iz }
  }
  const sample = (
    grid: Float32Array | Uint8Array,
    cols: number,
    step: number,
    x: number,
    z: number
  ): number => {
    const { i, fx, fz } = square(cols, step, x, z)
    return (
      (grid[i]! * (1 - fx) + grid[i + 1]! * fx) * (1 - fz) +
      (grid[i + cols]! * (1 - fx) + grid[i + cols + 1]! * fx) * fz
    )
  }

  // every byte holds a snow amount and a ground colour, worked out once here
  const colors = ground.colors.map(rgb)
  const white = colors[2]!
  const palette = Array.from({ length: 256 }, (_, cell): Ground => {
    const t = Math.max(0, Math.min(1, ((cell >> 3) / 31 - 0.2) / 0.6))
    const snow = t * t * (3 - 2 * t)
    const [r, g, b] = colors[cell & 7]!
    return [
      r + (white[0] - r) * snow,
      g + (white[1] - g) * snow,
      b + (white[2] - b) * snow,
      snow,
    ]
  })

  return {
    grid: false,
    limit: file.limit,
    water: file.water,
    towns: file.towns,
    roads: file.roads,
    plots: file.plots,
    heightAt: (x, z) => {
      return sample(heights, file.cols, file.step, x, z)
    },
    groundAt: (x, z) => {
      const { i, fx, fz } = square(ground.cols, ground.step, x, z)
      const a = palette[cells[i]!]!
      const b = palette[cells[i + 1]!]!
      const c = palette[cells[i + ground.cols]!]!
      const d = palette[cells[i + ground.cols + 1]!]!
      const blend = (n: 0 | 1 | 2 | 3): number => {
        return (
          (a[n] * (1 - fx) + b[n] * fx) * (1 - fz) +
          (c[n] * (1 - fx) + d[n] * fx) * fz
        )
      }
      return [blend(0), blend(1), blend(2), blend(3)]
    },
    treesAt: (x, z) => {
      return sample(trees, ground.cols, ground.step, x, z) / 63
    },
  }
}

export const GRID_WORLD: World = {
  grid: true,
  limit: 1875,
  water: 0,
  towns: [],
  roads: [],
  plots: [],
  heightAt: () => {
    return 0
  },
  groundAt: () => {
    return [0, 0, 0, 0]
  },
  treesAt: () => {
    return 0
  },
}

// this share of a town's size counts as being in it
const INSIDE = 0.65

export const nearest = <T extends { x: number; z: number }>(
  items: T[],
  x: number,
  z: number
): { item: T | undefined; distance: number } => {
  let item: T | undefined
  let distance = Number.POSITIVE_INFINITY
  for (const candidate of items) {
    const far = Math.hypot(candidate.x - x, candidate.z - z)
    if (far < distance) {
      item = candidate
      distance = far
    }
  }
  return { item, distance }
}

// the town around a point: "Alder", "Near Alder" or "Wilderness"
export const areaAt = (world: World, x: number, z: number): string => {
  const { item: town, distance } = nearest(world.towns, x, z)
  if (town && distance < town.size * INSIDE) return town.name
  return town && distance < 700
    ? m.map_place_near({ town: town.name })
    : m.map_place_wilderness()
}

// "Farm, Alder", "Near Alder", or the coordinates when nothing is named
export const placeAt = (world: World, x: number, z: number): string => {
  if (world.grid) {
    return m.map_readout({ x: Math.round(x), z: Math.round(z) })
  }
  const plot = nearest(world.plots, x, z)
  if (!plot.item || plot.distance >= 70) return areaAt(world, x, z)
  const town = nearest(world.towns, x, z)
  return town.item && town.distance < town.item.size * INSIDE
    ? m.map_place_in_town({ place: plot.item.name, town: town.item.name })
    : plot.item.name
}
