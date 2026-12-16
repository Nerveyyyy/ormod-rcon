import { describe, expect, it } from 'vitest'
import type { Death, Movement } from '@/features/map/movement'
import {
  glideTo,
  mergeMovement,
  POLL_MS,
  positionAt,
  shownAt,
  tracksOf,
  WINDOW_MS,
} from '@/features/map/movement'

const NOW = 1_000_000_000

const player = (steamId: string, name = steamId) => {
  return { steamId, name }
}

const death = (id: string, at: number, killer: number | null): Death => {
  return {
    id,
    at,
    player: 0,
    killer,
    killerName: null,
    weapon: null,
    cause: 'Bullet',
    distance: null,
    headshot: false,
    x: 0,
    z: 0,
  }
}

const known: Movement = {
  seed: '42',
  players: [player('a'), player('b')],
  frames: [
    { at: NOW - WINDOW_MS + 5_000, players: [0], x: [1], z: [1] },
    { at: NOW - 10_000, players: [0, 1], x: [2, 20], z: [2, 20] },
  ],
  deaths: [death('d1', NOW - 12_000, 1)],
}

describe('mergeMovement', () => {
  it('appends new frames under the known player numbers', () => {
    const next: Movement = {
      seed: '42',
      players: [player('c'), player('b', 'renamed')],
      frames: [{ at: NOW, players: [0, 1], x: [30, 21], z: [30, 21] }],
      deaths: [death('d2', NOW, 1)],
    }
    const merged = mergeMovement(known, next, NOW)
    expect(merged.players).toEqual([
      player('a'),
      player('b', 'renamed'),
      player('c'),
    ])
    expect(merged.frames.at(-1)).toEqual({
      at: NOW,
      players: [2, 1],
      x: [30, 21],
      z: [30, 21],
    })
    expect(merged.deaths.at(-1)).toMatchObject({ player: 2, killer: 1 })
  })

  it('drops what is older than the window', () => {
    const next = { ...known, players: [], frames: [], deaths: [] }
    const merged = mergeMovement(known, next, NOW + 6_000)
    expect(merged.frames).toEqual([known.frames[1]])
  })

  it('keeps a death once when an answer repeats it', () => {
    const merged = mergeMovement(known, { ...known, frames: [] }, NOW)
    expect(merged.deaths).toHaveLength(1)
  })

  it('starts over on another world', () => {
    const next = { ...known, seed: '43', frames: [], deaths: [] }
    expect(mergeMovement(known, next, NOW)).toEqual(next)
  })
})

describe('positionAt', () => {
  const [walk, jump, gap] = tracksOf({
    seed: '42',
    players: [player('walk'), player('jump'), player('gap')],
    frames: [
      { at: 0, players: [0, 1, 2], x: [0, 0, 0], z: [0, 0, 0] },
      { at: 10, players: [0, 1], x: [100, 300], z: [50, 0] },
      { at: 20, players: [0, 1, 2], x: [100, 300, 10], z: [50, 0, 0] },
    ],
    deaths: [],
  })

  it('moves between two frames', () => {
    expect(positionAt(walk!, 5)).toEqual({ x: 50, z: 25 })
    expect(positionAt(walk!, 99)).toMatchObject({ x: 100, z: 50 })
  })

  it('does not glide over a jump of more than 250 m', () => {
    expect(positionAt(jump!, 9)).toMatchObject({ x: 0, z: 0 })
    expect(positionAt(jump!, 10)).toMatchObject({ x: 300, z: 0 })
  })

  it('does not glide over a frame without the player', () => {
    expect(positionAt(gap!, 15)).toMatchObject({ x: 0, z: 0 })
  })

  it('has no place for someone never seen', () => {
    expect(positionAt([], 5)).toBeNull()
  })
})

describe('glideTo', () => {
  it('runs from what is shown to the newest frame over one poll', () => {
    const first = glideTo(null, 100_000, 0)
    expect(shownAt(first, 0)).toBe(100_000)
    const next = glideTo(first, 110_000, 5_000)
    expect(shownAt(next, 5_000 + POLL_MS / 2)).toBe(105_000)
    expect(shownAt(next, 60_000)).toBe(110_000)
  })

  it('catches up at once after a pause', () => {
    const first = glideTo(null, 100_000, 0)
    expect(shownAt(glideTo(first, 500_000, 0), 0)).toBe(500_000)
  })
})
