import type { Rgb, World } from './world'

// The ground picture that lies over the terrain: climate, relief, water, roads
// and plots. Its colours are the picture itself, not the interface.
const TEXTURE = 4096
const SHADE = 1876

const ROCK: Rgb = [112, 108, 101]
const SHORE: Rgb = [118, 108, 84]
const SHALLOW: Rgb = [49, 78, 92]
const DEEP: Rgb = [24, 42, 56]
const WOODS: Rgb = [45, 56, 41]
const SNOWY_WOODS: Rgb = [124, 136, 136]
const PLAIN = '#1f262d'

const ROADS = {
  track: { width: 3, color: '#75695a', edge: 'rgba(20,22,20,.28)' },
  rural: { width: 5, color: '#857a67', edge: 'rgba(20,22,20,.42)' },
  city: { width: 7, color: '#8f877a', edge: 'rgba(20,22,20,.5)' },
  highway: { width: 10, color: '#9a9285', edge: 'rgba(20,22,20,.5)' },
} as const

export interface Tree {
  x: number
  z: number
  height: number
  size: number
  tint: number
  snow: number
}

const mix = (a: Rgb, b: Rgb, t: number): Rgb => {
  return [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
  ]
}

const clamp = (value: number, low = 0, high = 1): number => {
  return Math.max(low, Math.min(high, value))
}

const surface = (
  size: number,
  settings?: CanvasRenderingContext2DSettings
): CanvasRenderingContext2D => {
  const canvas = document.createElement('canvas')
  canvas.width = size
  canvas.height = size
  const context = canvas.getContext('2d', settings)
  if (!context) throw new Error('no 2d canvas')
  return context
}

const groundColor = (world: World, x: number, z: number): Rgb => {
  const { water } = world
  const height = world.heightAt(x, z)
  const sea = mix(SHALLOW, DEEP, clamp((water - height) / 2))
  const dry = clamp((height - water + 0.25) / 0.5)
  if (dry === 0) return sea
  // wobbles the squares so their edges look natural
  const [r, g, b, snow] = world.groundAt(
    x + Math.sin(z * 0.31 + x * 0.11) * 3 + Math.sin(z * 0.9) * 1.5,
    z + Math.sin(x * 0.29 - z * 0.13) * 3 + Math.sin(x * 0.83) * 1.5
  )
  const woods = clamp((world.treesAt(x, z) - 0.3) / 0.4)
  let color = mix([r, g, b], mix(WOODS, SNOWY_WOODS, snow), woods * 0.6)
  color = mix(SHORE, color, clamp((height - water) / 0.9 + snow))
  // light from the north-west, the way printed maps do it
  const dx = world.heightAt(x + 4, z) - world.heightAt(x - 4, z)
  const dz = world.heightAt(x, z + 4) - world.heightAt(x, z - 4)
  const steep = Math.hypot(dx, dz) / 8
  // snow slides off steep ground
  color = mix(color, ROCK, clamp((steep - 0.45) / 0.5) * 0.75)
  const light = clamp(
    1 + ((dx - dz) / 8) * 1.3 - steep * 0.28,
    0.42,
    1.5 - snow * 0.3
  )
  return mix(sea, [color[0] * light, color[1] * light, color[2] * light], dry)
}

export const paintGround = (world: World, trees: Tree[]): HTMLCanvasElement => {
  if (world.grid) {
    const plain = surface(1)
    plain.fillStyle = PLAIN
    plain.fillRect(0, 0, 1, 1)
    return plain.canvas
  }

  const { limit } = world
  const metre = (limit * 2) / SHADE
  const relief = surface(SHADE)
  const image = relief.createImageData(SHADE, SHADE)
  for (let py = 0; py < SHADE; py++) {
    const z = limit - (py + 0.5) * metre
    for (let px = 0; px < SHADE; px++) {
      const [r, g, b] = groundColor(world, -limit + (px + 0.5) * metre, z)
      const o = (py * SHADE + px) * 4
      image.data[o] = r
      image.data[o + 1] = g
      image.data[o + 2] = b
      image.data[o + 3] = 255
    }
  }
  relief.putImageData(image, 0, 0)

  const g = surface(TEXTURE)
  g.imageSmoothingQuality = 'high'
  g.drawImage(relief.canvas, 0, 0, TEXTURE, TEXTURE)
  const k = TEXTURE / (limit * 2)
  const trace = (points: [number, number][]): void => {
    g.beginPath()
    for (const [x, z] of points) g.lineTo((x + limit) * k, (limit - z) * k)
  }

  g.lineCap = 'round'
  g.lineJoin = 'round'
  for (const type of ['track', 'rural', 'city', 'highway'] as const) {
    const { width, color, edge } = ROADS[type]
    const roads = world.roads.filter((road) => {
      return road.type === type
    })
    for (const [style, extra] of [
      [edge, 2.5],
      [color, 0],
    ] as const) {
      g.strokeStyle = style
      g.lineWidth = (width + extra) * k
      for (const road of roads) {
        trace(road.points)
        g.stroke()
      }
    }
  }

  g.setLineDash([7 * k, 5 * k])
  g.strokeStyle = 'rgba(40,46,52,.42)'
  g.lineWidth = 1.1 * k
  for (const road of world.roads) {
    if (road.type !== 'powerline') continue
    trace(road.points)
    g.stroke()
  }
  g.setLineDash([])

  for (const plot of world.plots) {
    trace(plot.outline)
    g.closePath()
    g.fillStyle = plot.safe ? 'rgba(70,160,90,.45)' : 'rgba(112,102,86,.42)'
    g.fill()
    g.strokeStyle = plot.safe ? 'rgba(60,150,80,.95)' : 'rgba(30,30,26,.5)'
    g.lineWidth = (plot.safe ? 2 : 1.1) * k
    g.stroke()
  }

  // soft shadows so trees and buildings sit on the ground when seen from above
  g.fillStyle = 'rgba(12,16,14,.3)'
  for (const tree of trees) {
    g.beginPath()
    g.arc(
      (tree.x + 1.6 + limit) * k,
      (limit - tree.z + 1.6) * k,
      2.7 * tree.size * k,
      0,
      7
    )
    g.fill()
  }
  g.fillStyle = 'rgba(10,12,12,.42)'
  for (const plot of world.plots) {
    for (const building of plot.buildings) {
      const [x, z, , rotation, w, h, d] = building as Building
      const drop = Math.min(h, 14) * 0.4
      g.save()
      g.translate((x + drop + limit) * k, (limit - z + drop) * k)
      g.rotate((rotation * Math.PI) / 180)
      g.fillRect((-w / 2) * k, (-d / 2) * k, w * k, d * k)
      g.restore()
    }
  }
  return g.canvas
}

// the file's shape, checked by the api but typed as a plain list
export type Building = [
  x: number,
  z: number,
  y: number,
  rotation: number,
  width: number,
  height: number,
  depth: number,
  pitched: number,
]

const noise = (n: number): number => {
  const value = Math.sin(n) * 43758.5453
  return value - Math.floor(value)
}

// the file knows how thickly trees grow, not where each one stands, so these
// are scattered to match
export const scatterTrees = (world: World): Tree[] => {
  if (world.grid) return []
  const { limit, water } = world
  const size = 1250
  const g = surface(size, { willReadFrequently: true })
  const k = size / (limit * 2)
  const trace = (points: [number, number][]): void => {
    g.beginPath()
    for (const [x, z] of points) g.lineTo((x + limit) * k, (limit - z) * k)
  }
  g.lineCap = 'round'
  for (const road of world.roads) {
    g.lineWidth = (road.type === 'powerline' ? 10 : 16) * k
    trace(road.points)
    g.stroke()
  }
  g.lineWidth = 6 * k
  for (const plot of world.plots) {
    trace(plot.outline)
    g.closePath()
    g.fill()
    g.stroke()
  }
  const blocked = g.getImageData(0, 0, size, size).data

  const trees: Tree[] = []
  const gap = 15
  let n = 0
  for (let z = -limit + gap; z < limit; z += gap) {
    for (let x = -limit + gap; x < limit; x += gap) {
      n++
      const tx = x + (noise(n * 12.9) - 0.5) * gap * 1.3
      const tz = z + (noise(n * 78.2) - 0.5) * gap * 1.3
      if (Math.abs(tx) > limit - 4 || Math.abs(tz) > limit - 4) continue
      if (noise(n * 3.7) > world.treesAt(tx, tz) * 1.1) continue
      const height = world.heightAt(tx, tz)
      if (height < water + 0.8) continue
      const pixel =
        Math.floor((limit - tz) * k) * size + Math.floor((tx + limit) * k)
      if (blocked[pixel * 4 + 3]) continue
      trees.push({
        x: tx,
        z: tz,
        height,
        size: 0.7 + noise(n * 5.1) * 0.7,
        tint: noise(n * 9.3),
        snow: world.groundAt(tx, tz)[3],
      })
    }
  }
  return trees
}
