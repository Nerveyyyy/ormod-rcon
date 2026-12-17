import type { Death, Movement, Track } from './movement'
import { playersAt, positionAt } from './movement'

const MINUTE_MS = 60_000

export const SPANS = ['30m', '1h', '3h', '6h'] as const
export type Span = (typeof SPANS)[number]
// the api thins out more than six hours of ten second polls
export const SPAN_MS: Record<Span, number> = {
  '30m': 30 * MINUTE_MS,
  '1h': 60 * MINUTE_MS,
  '3h': 180 * MINUTE_MS,
  '6h': 360 * MINUTE_MS,
}

// how many seconds pass in one
export const SPEEDS = ['1', '10', '30', '60', '120'] as const
export type Speed = (typeof SPEEDS)[number]

export interface Play {
  at: number
  // when it ran on from there, null while it is paused
  since: number | null
  speed: Speed
}

export const playedAt = (
  { at, since, speed }: Play,
  to: number,
  now: number
): number => {
  if (since === null) return at
  return Math.min(to, at + Math.max(0, now - since) * Number(speed))
}

// the window that starts at a moment, or the newest one when it would end
// after now
export const windowFrom = (
  from: number,
  span: Span,
  now: number
): { from: number; to: number; newest: boolean } => {
  const newest = from + SPAN_MS[span] >= now
  const to = newest ? now : from + SPAN_MS[span]
  return { from: to - SPAN_MS[span], to, newest }
}

// a kill or a death of the selected player
export interface Encounter {
  death: Death
  kill: boolean
  // where the killer was, which no one saved at that very moment
  killer: { x: number; z: number } | null
}

export const encountersOf = (
  { deaths, frames }: Pick<Movement, 'deaths' | 'frames'>,
  tracks: Track[],
  poll: number,
  player: number
): Encounter[] => {
  return deaths
    .filter((death) => {
      return death.player === player || death.killer === player
    })
    .map((death) => {
      const { killer } = death
      const seen =
        killer !== null &&
        killer !== death.player &&
        playersAt(frames, poll, death.at).includes(killer)
      return {
        death,
        kill: death.player !== player,
        killer: seen ? positionAt(tracks[killer]!, death.at) : null,
      }
    })
}

export const NEAR_M = 300

// everyone else near a player, the closest first
export const nearbyAt = (
  players: number[],
  tracks: Track[],
  player: number,
  at: number
): { player: number; metres: number }[] => {
  const here = players.includes(player) && positionAt(tracks[player]!, at)
  if (!here) return []
  return players
    .flatMap((other) => {
      const there = other !== player && positionAt(tracks[other]!, at)
      if (!there) return []
      const metres = Math.hypot(there.x - here.x, there.z - here.z)
      return metres <= NEAR_M ? [{ player: other, metres }] : []
    })
    .sort((a, b) => {
      return a.metres - b.metres
    })
}
