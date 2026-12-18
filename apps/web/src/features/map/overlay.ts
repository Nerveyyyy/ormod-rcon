import { m } from '@/paraglide/messages.js'
import type { BaseState, ServerBase } from './bases'
import { baseState } from './bases'
import type { Death, Track } from './movement'
import { lastAt, positionAt, WINDOW_MS } from './movement'
import type { Projected, Scene } from './scene'
import type { Encounter } from './timeline'
import type { World } from './world'

const TAIL_MS = 2 * 60_000
// how long before and after a kill the line between the two is there
const ENCOUNTER_MS = 30_000
const GRID_STEP = 250
// camera distances in metres at which detail comes in
const NAMES_WITHIN = 3_400
const PLACES_WITHIN = 4_600
const TAILS_WITHIN = 5_200
// a dot grows from the first to the second as the camera comes closer, so a
// full town stays apart from far away
const DOT_RADIUS = [6.5, 9] as const
const DOT_FAR = 6_500
const DOT_NEAR = 1_500

export interface OverlayView {
  names: string[]
  tracks: Track[]
  online: number[]
  selected: number | null
  // the team of the selected one
  mates: number[]
  deaths: Death[]
  layers: {
    towns: boolean
    places: boolean
    names: boolean
    deaths: boolean
    bases: boolean
  }
  bases: ServerBase[]
  // the steamId of the selected one, whose bases stand out
  steamId: string | undefined
  // the base whose card is open
  base: string | null
  // kills and deaths of the selected one, in the timeline
  encounters: Encounter[]
  // where the way of the selected one starts
  from: number
  // the moment the dots stand at
  shown: number
}

export type Hit =
  | { x: number; y: number; player: number }
  | { x: number; y: number; death: Death }
  | { x: number; y: number; base: string }

export interface Overlay {
  draw: (view: OverlayView) => void
  hitAt: (x: number, y: number) => Hit | null
}

type Box = [left: number, top: number, right: number, bottom: number]

interface LabelStyle {
  weight: 500 | 600
  size: number
  color: string
  gap: number
  // right of the point instead of centred above it
  beside?: boolean
  // drawn even where it covers something
  force?: boolean
}

// the marks over the 3D picture: dots, trails, crosses and names
export const createOverlay = (
  canvas: HTMLCanvasElement,
  world: World,
  scene: Scene
): Overlay => {
  const ctx = canvas.getContext('2d')
  if (!ctx) throw new Error('no 2d canvas')
  const styles = getComputedStyle(document.documentElement)
  const token = (name: string): string => {
    return styles.getPropertyValue(name).trim()
  }
  const color = {
    halo: token('--map-halo'),
    player: token('--map-player'),
    mate: token('--map-mate'),
    base: token('--map-base'),
    trail: token('--map-trail'),
    selected: token('--map-selected'),
    selectedDot: token('--map-selected-dot'),
    selectedName: token('--map-selected-name'),
    death: token('--map-death'),
    place: token('--map-place'),
    safe: token('--map-safe'),
    name: token('--title'),
    grid: token('--muted'),
  }
  const family = token('--font')

  // a name that stands on many plots says little from far away
  const counts = new Map<string, number>()
  for (const { name } of world.plots) {
    counts.set(name, (counts.get(name) ?? 0) + 1)
  }
  const places = world.plots
    .map((plot) => {
      return { ...plot, rank: plot.safe ? 0 : (counts.get(plot.name) ?? 0) }
    })
    .sort((a, b) => {
      return a.rank - b.rank
    })

  let hits: Hit[] = []
  let taken: Box[] = []
  // where the names start in it, after the dots
  let firstName = 0
  let radius = 0
  let width = 0
  let height = 0

  const inView = ({ x, y, visible }: Projected): boolean => {
    return visible && x > -30 && y > -30 && x < width + 30 && y < height + 30
  }
  const covered = (box: Box, first = 0): number => {
    return taken.filter((other, i) => {
      return (
        i >= first &&
        box[0] < other[2] &&
        box[2] > other[0] &&
        box[1] < other[3] &&
        box[3] > other[1]
      )
    }).length
  }
  const label = (
    text: string,
    { x, y }: { x: number; y: number },
    { weight, size, color: fill, gap, beside, force }: LabelStyle
  ): void => {
    ctx.font = `${weight} ${size}px ${family}`
    const wide = ctx.measureText(text).width
    const left = beside ? x + gap : x - wide / 2
    const top = beside ? y - 8 : y - gap - 8
    const box: Box = [left - 4, top - 2, left + wide + 4, top + 17]
    if (!force && covered(box)) return
    taken.push(box)
    ctx.lineWidth = 3.5
    ctx.lineJoin = 'round'
    ctx.strokeStyle = color.halo
    ctx.fillStyle = fill
    ctx.textBaseline = 'middle'
    ctx.strokeText(text, left, top + 8)
    ctx.fillText(text, left, top + 8)
  }

  const drawCross = ({ x, y }: Projected, size: number): void => {
    ctx.beginPath()
    ctx.moveTo(x - size, y - size)
    ctx.lineTo(x + size, y + size)
    ctx.moveTo(x + size, y - size)
    ctx.lineTo(x - size, y + size)
    ctx.stroke()
  }
  const drawDeaths = (deaths: Death[], from: number, now: number): void => {
    for (const death of deaths) {
      const p = scene.project(death.x, death.z, 1)
      if (!inView(p)) continue
      const age = Math.max(0, Math.min(1, (now - death.at) / (now - from)))
      ctx.globalAlpha = 0.35 + 0.65 * (1 - age)
      ctx.lineWidth = 5
      ctx.strokeStyle = color.halo
      drawCross(p, 4.5)
      ctx.lineWidth = 2.2
      ctx.strokeStyle = color.death
      drawCross(p, 4.5)
      hits.push({ x: p.x, y: p.y, death })
    }
    ctx.globalAlpha = 1
  }

  const drawBases = (
    bases: ServerBase[],
    steamId: string | undefined,
    open: string | null
  ): void => {
    const half = radius * 0.85
    for (const base of bases) {
      const p = scene.project(base.x, base.z, 1)
      if (!inView(p)) continue
      const state: BaseState = baseState(base, steamId)
      const chosen = base.id === open
      ctx.globalAlpha = state === 'other' ? 0.35 : 1
      ctx.lineJoin = 'round'
      ctx.lineWidth = state === 'mine' || chosen ? 5 : 3
      ctx.strokeStyle = state === 'mine' || chosen ? color.selected : color.halo
      ctx.fillStyle = color.base
      ctx.beginPath()
      if (base.poi) {
        ctx.moveTo(p.x, p.y - half * 1.3)
        ctx.lineTo(p.x + half * 1.3, p.y)
        ctx.lineTo(p.x, p.y + half * 1.3)
        ctx.lineTo(p.x - half * 1.3, p.y)
        ctx.closePath()
      } else {
        ctx.rect(p.x - half, p.y - half, half * 2, half * 2)
      }
      ctx.stroke()
      ctx.fill()
      hits.push({ x: p.x, y: p.y, base: base.id })
    }
    ctx.globalAlpha = 1
  }

  const drawTrail = (
    track: Track,
    from: number,
    to: number,
    stroke: string,
    lineWidth: number,
    // how strong it is at either end
    [oldest, newest]: [oldest: number, newest: number]
  ): void => {
    ctx.lineWidth = lineWidth
    ctx.strokeStyle = stroke
    let last: Projected | null = null
    for (let i = Math.max(0, lastAt(track, from)); i < track.length; i++) {
      const point = track[i]!
      const end = point.at >= to
      const at = end ? positionAt(track, to) : point
      if (!at) return
      const p = scene.project(at.x, at.z, 2)
      if (last && point.linked) {
        const age = Math.max(0, (Math.min(point.at, to) - from) / (to - from))
        ctx.globalAlpha = oldest + (newest - oldest) * age
        ctx.beginPath()
        ctx.moveTo(last.x, last.y)
        ctx.lineTo(p.x, p.y)
        ctx.stroke()
      }
      if (end) break
      last = p
    }
    ctx.globalAlpha = 1
  }

  // how far up or down a name goes to stay clear of other names
  const freeRow = (text: string, { x, y }: Projected, gap: number): number => {
    ctx.font = `600 13px ${family}`
    const left = x + gap - 4
    const right = left + ctx.measureText(text).width + 8
    let row = 0
    let least = Number.POSITIVE_INFINITY
    for (const option of [0, 12, -12, 24, -24, 36, -36, 48, -48]) {
      const top = y + option - 10
      const blocked = covered([left, top, right, top + 19], firstName)
      if (blocked < least) [row, least] = [option, blocked]
    }
    return row
  }

  // The line between the two of a kill. The game says where the victim fell,
  // the killer stood somewhere near the ring.
  const drawEncounter = (
    { death, kill, killer }: Encounter,
    names: string[]
  ): void => {
    const fell = scene.project(death.x, death.z, 2)
    const stood = killer && scene.project(killer.x, killer.z, 2)
    const ring = radius + 8
    for (const [lineWidth, stroke] of [
      [5, color.halo],
      [2.2, color.death],
    ] as const) {
      ctx.lineWidth = lineWidth
      ctx.strokeStyle = stroke
      ctx.beginPath()
      ctx.arc(fell.x, fell.y, ring, 0, 7)
      ctx.stroke()
      if (!stood) continue
      const long = Math.hypot(stood.x - fell.x, stood.y - fell.y)
      ctx.setLineDash([6, 6])
      ctx.beginPath()
      ctx.arc(stood.x, stood.y, ring, 0, 7)
      if (long > 2 * ring) {
        const x = ((stood.x - fell.x) / long) * ring
        const y = ((stood.y - fell.y) / long) * ring
        ctx.moveTo(fell.x + x, fell.y + y)
        ctx.lineTo(stood.x - x, stood.y - y)
      }
      ctx.stroke()
      ctx.setLineDash([])
    }
    const at = kill ? fell : stood
    const other = names[(kill ? death.player : death.killer) ?? -1]
    if (!at || !other) return
    const text = kill ? other : m.map_timeline_about({ name: other })
    const gap = ring + 5
    label(
      text,
      { x: at.x, y: at.y + freeRow(text, at, gap) },
      {
        weight: 600,
        size: 13,
        color: color.name,
        gap,
        beside: true,
        force: true,
      }
    )
  }

  // town names move out of the way of dots, and give up and cover them when
  // there is no room
  const drawTowns = (far: number): void => {
    const size = far < 3_000 ? 17 : 14.5
    ctx.font = `600 ${size}px ${family}`
    for (const town of world.towns) {
      const p = scene.project(town.x, town.z, 12)
      if (!inView(p)) continue
      const half = ctx.measureText(town.name).width / 2 + 4
      let gap = 4
      let least = Number.POSITIVE_INFINITY
      for (const option of [4, 20, -14, 34, -28]) {
        const top = p.y - option - 10
        const blocked = covered([p.x - half, top, p.x + half, top + 19])
        if (blocked < least) [gap, least] = [option, blocked]
      }
      label(town.name, p, {
        weight: 600,
        size,
        color: color.name,
        gap,
        force: width > 700,
      })
    }
  }
  const drawPlaces = (far: number): void => {
    let most = 3
    if (far < 1_300) most = Number.POSITIVE_INFINITY
    else if (far < 2_200) most = 20
    else if (far < 3_200) most = 7
    for (const place of places) {
      if (place.rank > most) break
      const p = scene.project(place.x, place.z, 8)
      if (!inView(p)) continue
      label(place.name, p, {
        weight: 500,
        size: 12.5,
        color: place.safe ? color.safe : color.place,
        gap: 4,
      })
    }
  }
  // along the south and west edges, and at the crossings once those are out of
  // sight
  const drawCoordinates = (far: number): void => {
    const style = { weight: 500, size: 12.5, color: color.grid } as const
    const last = Math.floor(world.limit / GRID_STEP) * GRID_STEP
    for (let at = -last; at <= last; at += GRID_STEP) {
      const south = scene.project(at, -world.limit)
      const west = scene.project(-world.limit, at)
      if (inView(south)) label(String(at), south, { ...style, gap: -12 })
      if (inView(west)) label(String(at), west, { ...style, gap: 0 })
      if (far > PLACES_WITHIN) continue
      for (let z = -last; z <= last; z += GRID_STEP) {
        const p = scene.project(at, z)
        if (inView(p)) label(`${at}, ${z}`, p, { ...style, gap: 10 })
      }
    }
  }

  const draw = (view: OverlayView): void => {
    const ratio = Math.min(2, window.devicePixelRatio)
    width = canvas.clientWidth
    height = canvas.clientHeight
    if (
      canvas.width !== Math.round(width * ratio) ||
      canvas.height !== Math.round(height * ratio)
    ) {
      canvas.width = Math.round(width * ratio)
      canvas.height = Math.round(height * ratio)
    }
    ctx.setTransform(ratio, 0, 0, ratio, 0, 0)
    ctx.clearRect(0, 0, width, height)
    ctx.lineCap = 'round'
    hits = []
    taken = []
    const { tracks, selected, mates, layers, from, shown } = view
    const far = scene.distance()
    const [small, large] = DOT_RADIUS
    const close = (DOT_FAR - far) / (DOT_FAR - DOT_NEAR)
    radius = small + (large - small) * Math.max(0, Math.min(1, close))

    if (layers.deaths) drawDeaths(view.deaths, from, shown)
    if (layers.bases) drawBases(view.bases, view.steamId, view.base)

    const dots = view.online.flatMap((player) => {
      const at = positionAt(tracks[player] ?? [], shown)
      const p = at && scene.project(at.x, at.z, 2)
      return p && inView(p) ? [{ player, p }] : []
    })
    if (far < TAILS_WITHIN) {
      for (const { player } of dots) {
        if (player === selected || mates.includes(player)) continue
        const track = tracks[player] ?? []
        drawTrail(track, shown - TAIL_MS, shown, color.trail, 1.6, [0.12, 1])
      }
    }
    for (const player of mates) {
      const track = tracks[player] ?? []
      drawTrail(track, shown - WINDOW_MS, shown, color.mate, 2, [0.1, 0.7])
    }
    if (selected !== null) {
      const track = tracks[selected] ?? []
      drawTrail(track, from, shown, color.selected, 3, [0.35, 1])
    }
    const encounters = view.encounters.filter(({ death }) => {
      return Math.abs(shown - death.at) <= ENCOUNTER_MS
    })
    // the chosen one is named first and its dot is drawn last, on top, with
    // its team next
    const rank = (player: number): number => {
      if (player === selected) return 2
      return mates.includes(player) ? 1 : 0
    }
    dots.sort((a, b) => {
      return rank(b.player) - rank(a.player)
    })
    for (const { player, p } of [...dots].reverse()) {
      const chosen = player === selected
      const mate = mates.includes(player)
      taken.push([p.x - radius, p.y - radius, p.x + radius, p.y + radius])
      ctx.beginPath()
      ctx.arc(p.x, p.y, chosen || mate ? radius + 1.5 : radius, 0, 7)
      ctx.fillStyle = mate ? color.mate : color.player
      if (chosen) ctx.fillStyle = color.selectedDot
      ctx.fill()
      ctx.lineWidth = chosen ? 5 : 2.5
      ctx.strokeStyle = chosen ? color.selected : color.halo
      ctx.stroke()
      hits.push({ x: p.x, y: p.y, player })
    }

    firstName = taken.length
    for (const encounter of encounters) drawEncounter(encounter, view.names)
    if (layers.towns) drawTowns(far)
    for (const { player, p } of dots) {
      const text = view.names[player] ?? ''
      const gap = radius + 6
      if (rank(player) > 0) {
        const at = { x: p.x, y: p.y + freeRow(text, p, gap) }
        label(text, at, {
          weight: 600,
          size: 13,
          color: player === selected ? color.selectedName : color.mate,
          gap,
          beside: true,
          force: true,
        })
      } else if (layers.names && far <= NAMES_WITHIN) {
        label(text, p, {
          weight: 500,
          size: 13,
          color: color.name,
          gap,
          beside: true,
        })
      }
    }
    if (layers.places && far < PLACES_WITHIN) drawPlaces(far)
    if (world.grid) drawCoordinates(far)
  }

  return {
    draw,
    hitAt: (x, y) => {
      let best: Hit | null = null
      let least = 13
      for (const hit of hits) {
        const reach = 'death' in hit ? 0 : radius - 2
        const distance = Math.hypot(hit.x - x, hit.y - y) - reach
        if (distance < least) [best, least] = [hit, distance]
      }
      return best
    },
  }
}
