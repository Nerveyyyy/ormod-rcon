import { describe, expect, it } from 'vitest'
import { duration, timeAgo } from '@/lib/time'

const NOW = Date.parse('2026-12-13T12:00:00.000Z')

describe('timeAgo', () => {
  it('names the largest whole unit', () => {
    expect(timeAgo('2026-10-09T12:00:00.000Z', NOW)).toBe('65d ago')
    expect(timeAgo('2026-12-13T07:30:00.000Z', NOW)).toBe('4h ago')
    expect(timeAgo('2026-12-13T11:57:00.000Z', NOW)).toBe('3m ago')
  })

  it('says now under a minute', () => {
    expect(timeAgo('2026-12-13T11:59:30.000Z', NOW)).toBe('now')
  })
})

describe('duration', () => {
  it('shows hours and minutes, or days and hours', () => {
    expect(duration((4 * 60 + 48) * 60_000)).toBe('4h 48m')
    expect(duration(12 * 60_000)).toBe('12m')
    expect(duration((3 * 24 + 2) * 3_600_000)).toBe('3d 2h')
  })

  it('never goes below zero', () => {
    expect(duration(-5000)).toBe('0m')
  })
})
