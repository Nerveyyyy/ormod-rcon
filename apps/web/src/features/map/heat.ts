import type { HeatKind, HeatResponse } from '@ormod/api/schemas/heat'
import { m } from '@/paraglide/messages.js'
import { getLocale } from '@/paraglide/runtime.js'

export type { HeatKind }

export const HEAT_KINDS = [
  'deaths',
  'visitors',
  'time',
] as const satisfies HeatKind[]
export const HEAT_RANGES = ['1h', '6h', '24h', '7d'] as const
export type HeatRange = (typeof HEAT_RANGES)[number]

// pixels of the picture along one square
const SCALE = 3
// how far a square glows, in those pixels. Deaths are few and need more.
const SPREAD: Record<HeatKind, number> = {
  deaths: 5.2,
  visitors: 2.6,
  time: 2.6,
}
// the share of the picture that is as bright as it gets
const BRIGHTEST = 0.0008

const RAMP: Record<HeatKind, string> = {
  deaths: 'warm',
  visitors: 'cool',
  time: 'cool',
}

export interface Heat
  extends Pick<
    HeatResponse,
    'seed' | 'servers' | 'every' | 'cell' | 'cols' | 'total' | 'places'
  > {
  kind: HeatKind
  // one value per square, the empty ones too
  squares: Float32Array
  // the same smoothed, 0 to 255, its first row in the south
  picture: Uint8Array<ArrayBuffer>
}

// blurs along the rows and turns the picture, so twice blurs both ways
const blurAndTurn = (
  from: Float32Array,
  size: number,
  weights: number[]
): Float32Array => {
  const reach = (weights.length - 1) / 2
  const to = new Float32Array(from.length)
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const value = from[y * size + x]!
      if (value === 0) continue
      const last = Math.min(size - 1, x + reach)
      for (let at = Math.max(0, x - reach); at <= last; at++) {
        to[at * size + y]! += value * weights[at - x + reach]!
      }
    }
  }
  return to
}

const paintHeat = (
  squares: Float32Array,
  cols: number,
  kind: HeatKind
): Uint8Array<ArrayBuffer> => {
  const size = cols * SCALE
  const spread = SPREAD[kind]
  const reach = Math.ceil(spread * 2.6)
  const weights = Array.from({ length: reach * 2 + 1 }, (_, i) => {
    return Math.exp(-((i - reach) ** 2) / (2 * spread * spread))
  })
  const sharp = new Float32Array(size * size)
  for (let i = 0; i < sharp.length; i++) {
    const row = Math.floor(i / size / SCALE)
    sharp[i] = squares[row * cols + Math.floor((i % size) / SCALE)]!
  }
  const smooth = blurAndTurn(blurAndTurn(sharp, size, weights), size, weights)
  // every 7th pixel finds the limit as well, sorting them all took the longest
  const sorted = smooth
    .filter((_, i) => {
      return i % 7 === 0
    })
    .sort()
  const top = sorted[Math.floor(sorted.length * (1 - BRIGHTEST))] || 1
  const picture = new Uint8Array(smooth.length)
  for (let i = 0; i < smooth.length; i++) {
    picture[i] = Math.min(1, (smooth[i]! / top) ** 0.62) * 255
  }
  return picture
}

export const openHeat = (
  { cells, values, ...answer }: HeatResponse,
  kind: HeatKind
): Heat => {
  const { cols } = answer
  const squares = new Float32Array(cols * cols)
  cells.forEach((cell, i) => {
    squares[cell] = values[i]!
  })
  return { ...answer, kind, squares, picture: paintHeat(squares, cols, kind) }
}

// The squares around the pointer count too, the glow spreads that far. The
// same player can be in several of them, so visitors take the largest.
export const heatAt = (
  { cell, cols, squares, kind }: Heat,
  x: number,
  z: number
): number => {
  const half = (cell * cols) / 2
  const col = Math.floor((x + half) / cell)
  const row = Math.floor((z + half) / cell)
  let sum = 0
  let most = 0
  for (let r = Math.max(0, row - 1); r <= Math.min(cols - 1, row + 1); r++) {
    for (let c = Math.max(0, col - 1); c <= Math.min(cols - 1, col + 1); c++) {
      const value = squares[r * cols + c]!
      sum += value
      most = Math.max(most, value)
    }
  }
  return kind === 'visitors' ? most : sum
}

const decimal = (value: number, digits = 0): string => {
  return new Intl.NumberFormat(getLocale(), {
    minimumFractionDigits: digits,
    maximumFractionDigits: digits,
  }).format(value)
}

const spent = (seconds: number): string => {
  const minutes = seconds / 60
  if (minutes < 90) {
    return m.map_heat_minutes({ minutes: Math.max(1, Math.round(minutes)) })
  }
  const hours = minutes / 60
  return m.map_heat_hours({ hours: decimal(hours, hours < 100 ? 1 : 0) })
}

// "6", "106", "6.1 h"
export const heatValue = (kind: HeatKind, value: number): string => {
  return kind === 'time' ? spent(value) : decimal(value)
}

// "6 deaths", "106 players", "6.1 h spent"
export const heatText = (kind: HeatKind, value: number): string => {
  if (kind === 'deaths') return m.map_heat_deaths({ count: value })
  if (kind === 'visitors') return m.map_heat_players({ count: value })
  return m.map_heat_spent({ time: spent(value) })
}

export const heatTokens = (
  kind: HeatKind
): [low: string, mid: string, high: string] => {
  const ramp = `--map-heat-${RAMP[kind]}`
  return [`${ramp}-low`, `${ramp}-mid`, `${ramp}-high`]
}
