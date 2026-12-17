import { useEffect, useState } from 'react'
import type { Play, Span, Speed } from './timeline'
import { playedAt, SPAN_MS, windowFrom } from './timeline'

// the panel follows the playhead this often, the map on every frame
const TICK_MS = 500

export interface TimelineSearch {
  // the newest span when left out
  from?: number
  span: Span
  // where the playhead starts, the end when left out
  at?: number
}

export interface Timeline {
  from: number
  to: number
  span: Span
  // it ends now
  newest: boolean
  // the playhead, behind by up to one tick while it plays
  moment: number
  playing: boolean
  speed: Speed
  // the playhead at an animation frame
  timeAt: (now: number) => number
  seek: (at: number) => void
  // stops there
  show: (at: number) => void
  toggle: () => void
  setSpeed: (speed: Speed) => void
  // another window, the playhead goes along as far as it has to
  open: (from: number, span: Span) => void
}

export const useTimeline = (
  search: TimelineSearch | undefined,
  onChange: (next: TimelineSearch) => void
): Timeline | undefined => {
  const shown = search !== undefined
  const [wasShown, setWasShown] = useState(shown)
  // where the newest window ends, fixed so it does not ask again all the time
  const [now, setNow] = useState(Date.now)
  const [play, setPlay] = useState<Play | null>(null)
  if (shown !== wasShown) {
    setWasShown(shown)
    setNow(Date.now())
    setPlay(null)
  }

  const span = search?.span ?? '1h'
  const from = search?.from ?? now - SPAN_MS[span]
  const to = from + SPAN_MS[span]

  useEffect(() => {
    if (!play || play.since === null) return
    const timer = setTimeout(() => {
      const since = performance.now()
      const at = playedAt(play, to, since)
      setPlay({ ...play, at, since: at < to ? since : null })
    }, TICK_MS)
    return () => {
      clearTimeout(timer)
    }
  }, [play, to])

  if (!search) return
  const head = play ?? { at: search.at ?? to, since: null, speed: '30' }
  const moment = Math.max(from, Math.min(to, head.at))
  const playing = head.since !== null
  const timeAt = (frame: number): number => {
    return Math.max(from, Math.min(to, playedAt(head, to, frame)))
  }
  return {
    from,
    to,
    span,
    newest: search.from === undefined,
    moment,
    playing,
    speed: head.speed,
    timeAt,
    seek: (at) => {
      setPlay({ ...head, at, since: playing ? performance.now() : null })
    },
    show: (at) => {
      setPlay({ ...head, at, since: null })
    },
    toggle: () => {
      const frame = performance.now()
      if (playing) setPlay({ ...head, at: timeAt(frame), since: null })
      // from the start again once it ran to the end
      else setPlay({ ...head, at: moment < to ? moment : from, since: frame })
    },
    setSpeed: (speed) => {
      const frame = performance.now()
      setPlay({ at: timeAt(frame), since: playing ? frame : null, speed })
    },
    open: (start, length) => {
      const today = Date.now()
      const next = windowFrom(start, length, today)
      const at = timeAt(performance.now())
      setNow(today)
      setPlay({
        ...head,
        at: Math.max(next.from, Math.min(next.to, at)),
        since: null,
      })
      onChange({ from: next.newest ? undefined : next.from, span: length })
    },
  }
}
