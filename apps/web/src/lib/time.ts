import { getLocale } from '@/paraglide/runtime.js'

const MINUTE = 60_000
const HOUR = 60 * MINUTE
const DAY = 24 * HOUR

const UNITS: [Intl.RelativeTimeFormatUnit, number][] = [
  ['year', 365 * DAY],
  ['day', DAY],
  ['hour', HOUR],
  ['minute', MINUTE],
]

// "65d ago", "4h ago", "now"
export const timeAgo = (iso: string, now = Date.now()): string => {
  const rtf = new Intl.RelativeTimeFormat(getLocale(), {
    style: 'narrow',
    numeric: 'auto',
  })
  const diff = new Date(iso).getTime() - now
  for (const [unit, ms] of UNITS) {
    if (Math.abs(diff) >= ms) return rtf.format(Math.trunc(diff / ms), unit)
  }
  return rtf.format(0, 'second')
}

// "Oct 7, 03:26"
export const dateTime = (iso: string): string => {
  return new Intl.DateTimeFormat(getLocale(), {
    month: 'short',
    day: 'numeric',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
  }).format(new Date(iso))
}

// "03:26:41", or "Oct 7, 03:26:41" with the day
export const clock = (ms: number, day = false): string => {
  return new Intl.DateTimeFormat(getLocale(), {
    month: day ? 'short' : undefined,
    day: day ? 'numeric' : undefined,
    hour: '2-digit',
    minute: '2-digit',
    second: '2-digit',
    hourCycle: 'h23',
  }).format(ms)
}

// the local "2026-12-14T18:00" a datetime-local input holds
export const toLocalInput = (time: string | number): string => {
  const date = new Date(time)
  const offset = date.getTimezoneOffset() * MINUTE
  return new Date(date.getTime() - offset).toISOString().slice(0, 16)
}

// the local "2026-12-14", that many days on
export const localDay = (time: string | number, add = 0): string => {
  const date = new Date(time)
  date.setDate(date.getDate() + add)
  return toLocalInput(date.getTime()).slice(0, 10)
}

// "4h 48m", "12m", "3d 2h"
export const duration = (ms: number): string => {
  const total = Math.max(0, Math.floor(ms / MINUTE))
  const days = Math.floor(total / 1440)
  const hours = Math.floor((total % 1440) / 60)
  const minutes = total % 60
  const unit = (value: number, name: 'day' | 'hour' | 'minute'): string => {
    return new Intl.NumberFormat(getLocale(), {
      style: 'unit',
      unit: name,
      unitDisplay: 'narrow',
    }).format(value)
  }
  if (days > 0) return `${unit(days, 'day')} ${unit(hours, 'hour')}`
  if (hours > 0) return `${unit(hours, 'hour')} ${unit(minutes, 'minute')}`
  return unit(minutes, 'minute')
}
