import type { MovementResponse } from '@ormod/api/schemas/servers/_serverId/movement'

export type Movement = MovementResponse
export type Death = Movement['deaths'][number]

export const WINDOW_MS = 30 * 60_000
export const POLL_MS = 10_000
// a jump this far is a respawn or a teleport
const JUMP_M = 250
const CATCH_UP_MS = 60_000
// two missed polls in a row still count as one way, more is an empty server or
// one the panel lost
const GAP_POLLS = 3.5

// adds what a later answer brought, whose players have their own numbering
export const mergeMovement = (
  known: Movement | undefined,
  next: Movement,
  now: number
): Movement => {
  const base = known?.seed === next.seed ? known : undefined
  const players = [...(base?.players ?? [])]
  const indexes = new Map(
    players.map(({ steamId }, i) => {
      return [steamId, i]
    })
  )
  const renumbered = next.players.map((player) => {
    const index = indexes.get(player.steamId) ?? players.length
    players[index] = player
    return index
  })
  const seen = new Set(
    base?.deaths.map((death) => {
      return death.id
    })
  )
  const inWindow = ({ at }: { at: number }): boolean => {
    return at > now - WINDOW_MS
  }
  return {
    seed: next.seed,
    players,
    frames: [
      ...(base?.frames ?? []),
      ...next.frames.map((frame) => {
        return {
          ...frame,
          players: frame.players.map((i) => {
            return renumbered[i]!
          }),
        }
      }),
    ].filter(inWindow),
    deaths: [
      ...(base?.deaths ?? []),
      ...next.deaths
        .filter((death) => {
          return !seen.has(death.id)
        })
        .map((death) => {
          return {
            ...death,
            player: renumbered[death.player]!,
            killer: death.killer === null ? null : renumbered[death.killer]!,
          }
        }),
    ].filter(inWindow),
  }
}

// the last one at or before a moment, -1 for a moment before the first
export const lastAt = (items: { at: number }[], at: number): number => {
  let low = 0
  let high = items.length
  while (low < high) {
    const middle = (low + high) >> 1
    if (items[middle]!.at <= at) low = middle + 1
    else high = middle
  }
  return low - 1
}

// The usual time between two frames. A community picks how often the panel
// polls, and a long span comes thinned out.
export const pollOf = (frames: Movement['frames']): number => {
  const steps = frames
    .slice(1)
    .map((frame, i) => {
      return frame.at - frames[i]!.at
    })
    .sort((a, b) => {
      return a - b
    })
  return steps[steps.length >> 1] ?? POLL_MS
}

// Who was on the server at a moment: everyone in the frame before it, unless
// that one is too old to tell. A span starts up to one poll before its first
// frame, so that one counts for those moments too.
export const playersAt = (
  frames: Movement['frames'],
  poll: number,
  at: number
): number[] => {
  const frame = frames[Math.max(0, lastAt(frames, at))]
  return frame && Math.abs(at - frame.at) <= poll * GAP_POLLS
    ? frame.players
    : []
}

interface Point {
  at: number
  x: number
  z: number
  frame: number
  // walked here from the point before
  linked: boolean
}

export type Track = Point[]

// each player's way through the frames
export const tracksOf = ({ players, frames }: Movement): Track[] => {
  const tracks = players.map((): Track => {
    return []
  })
  const gap = pollOf(frames) * GAP_POLLS
  frames.forEach((frame, f) => {
    frame.players.forEach((player, i) => {
      const track = tracks[player]!
      const last = track.at(-1)
      const x = frame.x[i]!
      const z = frame.z[i]!
      const linked =
        last?.frame === f - 1 &&
        frame.at - last.at <= gap &&
        Math.hypot(x - last.x, z - last.z) <= JUMP_M
      track.push({ at: frame.at, x, z, frame: f, linked })
    })
  })
  return tracks
}

// the first point before a track starts and the last one after it ends, so ask
// playersAt whether the player was there at all
export const positionAt = (
  track: Track,
  at: number
): { x: number; z: number } | null => {
  const i = Math.max(0, lastAt(track, at))
  const here = track[i]
  if (!here) return null
  const next = track[i + 1]
  if (!next?.linked || at <= here.at) return here
  const t = (at - here.at) / (next.at - here.at)
  return {
    x: here.x + (next.x - here.x) * t,
    z: here.z + (next.z - here.z) * t,
  }
}

// The moment the map shows. It runs to the newest frame over one poll, so the
// dots move instead of jumping when an answer arrives.
export interface Glide {
  from: number
  to: number
  start: number
}

export const shownAt = ({ from, to, start }: Glide, now: number): number => {
  return from + (to - from) * Math.min(1, (now - start) / POLL_MS)
}

export const glideTo = (last: Glide | null, to: number, now: number): Glide => {
  const from = last ? shownAt(last, now) : to
  const near = from < to && to - from <= CATCH_UP_MS
  return { from: near ? from : to, to, start: now }
}
