import { act, renderHook } from '@testing-library/react'
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import type { Death, Movement } from '@/features/map/movement'
import { pollOf, tracksOf } from '@/features/map/movement'
import {
  encountersOf,
  nearbyAt,
  playedAt,
  SPAN_MS,
  windowFrom,
} from '@/features/map/timeline'
import type { TimelineSearch } from '@/features/map/use-timeline'
import { useTimeline } from '@/features/map/use-timeline'

const death = (
  at: number,
  player: number,
  killer: number | null,
  x = 0
): Death => {
  return {
    id: `${at}`,
    at,
    player,
    killer,
    killerName: null,
    weapon: null,
    cause: 'Bullet',
    distance: null,
    headshot: false,
    x,
    z: 0,
  }
}

const movement = (deaths: Death[]): Movement => {
  return {
    seed: '42',
    players: ['a', 'b', 'c'].map((steamId) => {
      return { steamId, name: steamId }
    }),
    // b walks east and leaves after 30, c stands far away
    frames: [0, 10, 20, 30, 40, 50].map((at) => {
      return at <= 30
        ? { at, players: [0, 1, 2], x: [0, at + 40, 900], z: [0, 0, 0] }
        : { at, players: [0, 2], x: [0, 900], z: [0, 0] }
    }),
    deaths,
  }
}

const encounters = (...deaths: Death[]) => {
  const data = movement(deaths)
  return encountersOf(data, tracksOf(data), pollOf(data.frames), 0)
}

describe('playedAt', () => {
  it('runs at its speed up to the end', () => {
    const play = { at: 1_000, since: 500, speed: '30' } as const
    expect(playedAt(play, 99_000, 1_500)).toBe(31_000)
    expect(playedAt(play, 20_000, 1_500)).toBe(20_000)
    expect(playedAt({ ...play, since: null }, 99_000, 1_500)).toBe(1_000)
  })
})

describe('windowFrom', () => {
  const now = 100 * SPAN_MS['1h']

  it('starts where asked', () => {
    const from = now - 5 * SPAN_MS['1h']
    expect(windowFrom(from, '1h', now)).toEqual({
      from,
      to: from + SPAN_MS['1h'],
      newest: false,
    })
  })

  it('is the newest one when it would end after now', () => {
    expect(windowFrom(now - SPAN_MS['30m'], '1h', now)).toEqual({
      from: now - SPAN_MS['1h'],
      to: now,
      newest: true,
    })
    expect(windowFrom(Number.POSITIVE_INFINITY, '3h', now).to).toBe(now)
  })
})

describe('encountersOf', () => {
  it('keeps the kills and deaths of one player', () => {
    const found = encounters(death(5, 1, 0), death(15, 2, 1), death(25, 0, 1))
    expect(
      found.map(({ death: { at }, kill }) => {
        return [at, kill]
      })
    ).toEqual([
      [5, true],
      [25, false],
    ])
  })

  it('places the killer between two frames', () => {
    expect(encounters(death(25, 0, 1))[0]?.killer).toEqual({ x: 65, z: 0 })
  })

  it('has no place for a killer who was not there', () => {
    const [left, fell, own] = encounters(
      death(45, 0, 1),
      death(46, 0, null),
      death(47, 0, 0)
    )
    expect(left).toMatchObject({ kill: false, killer: null })
    expect(fell).toMatchObject({ kill: false, killer: null })
    expect(own).toMatchObject({ kill: false, killer: null })
  })
})

describe('nearbyAt', () => {
  const tracks = tracksOf(movement([]))

  it('lists who is close with the distance', () => {
    expect(nearbyAt([0, 1, 2], tracks, 0, 20)).toEqual([
      { player: 1, metres: 60 },
    ])
  })

  it('lists nobody around a player who is not there', () => {
    expect(nearbyAt([0, 2], tracks, 1, 45)).toEqual([])
  })
})

describe('useTimeline', () => {
  beforeEach(() => {
    vi.useFakeTimers({ now: 1_800_000_000_000 })
  })
  afterEach(() => {
    vi.useRealTimers()
  })
  const open = (initial: TimelineSearch) => {
    const onChange = vi.fn()
    const hook = renderHook(
      (search: TimelineSearch) => {
        return useTimeline(search, onChange)!
      },
      { initialProps: initial }
    )
    return { ...hook, onChange }
  }

  it('opens the newest window at its end, and plays it from the start', () => {
    const { result } = open({ span: '1h' })
    expect(result.current).toMatchObject({
      from: 1_800_000_000_000 - SPAN_MS['1h'],
      moment: 1_800_000_000_000,
      playing: false,
    })
    act(() => {
      result.current.toggle()
    })
    for (let tick = 0; tick < 2; tick++) {
      act(() => {
        vi.advanceTimersByTime(500)
      })
    }
    expect(result.current.playing).toBe(true)
    expect(result.current.moment - result.current.from).toBeCloseTo(30_000, -2)
  })

  it('stops at the end', () => {
    const from = 1_700_000_000_000
    const at = from + SPAN_MS['30m'] - 10_000
    const { result } = open({ from, span: '30m', at })
    expect(result.current.moment).toBe(at)
    act(() => {
      result.current.toggle()
    })
    act(() => {
      vi.advanceTimersByTime(500)
    })
    expect(result.current).toMatchObject({
      moment: result.current.to,
      playing: false,
    })
  })

  it('keeps the playhead inside another window', () => {
    const from = 1_700_000_000_000
    const { result, onChange, rerender } = open({ from, span: '1h' })
    act(() => {
      result.current.open(result.current.to, '1h')
    })
    const next = onChange.mock.lastCall![0] as TimelineSearch
    expect(next).toEqual({ from: from + SPAN_MS['1h'], span: '1h' })
    rerender(next)
    expect(result.current.moment).toBe(from + SPAN_MS['1h'])
  })
})
