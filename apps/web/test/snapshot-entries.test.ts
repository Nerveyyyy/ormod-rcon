import { describe, expect, it } from 'vitest'
import { snapshotEntries } from '@/features/players/snapshot-entries'

const row = (id: string, createdAt: string, data: object) => {
  return { id, createdAt, polled: false, data }
}

describe('snapshotEntries', () => {
  it('folds the stored copy of the live read into it', () => {
    const entries = snapshotEntries(
      { fetchedAt: '2026-12-15T17:00:00.000Z', data: { a: 1, b: { c: 2 } } },
      [
        // the same values in another key order
        row('2', '2026-12-15T16:00:00.000Z', { b: { c: 2 }, a: 1 }),
        row('1', '2026-12-15T15:00:00.000Z', { a: 0 }),
      ]
    )
    expect(
      entries.map((entry) => {
        return entry.id
      })
    ).toEqual(['live', '1'])
    expect(entries[0]).toMatchObject({
      takenAt: '2026-12-15T17:00:00.000Z',
      since: '2026-12-15T16:00:00.000Z',
    })
  })

  it('dates a live read with new values from the read', () => {
    const [latest] = snapshotEntries(
      { fetchedAt: '2026-12-15T17:00:00.000Z', data: { a: 2 } },
      [row('1', '2026-12-15T15:00:00.000Z', { a: 1 })]
    )
    expect(latest?.since).toBe('2026-12-15T17:00:00.000Z')
  })

  it('puts a newer stored row above a cached live read', () => {
    const entries = snapshotEntries(
      { fetchedAt: '2026-12-15T17:00:00.000Z', data: { a: 1 } },
      [row('2', '2026-12-15T17:01:00.000Z', { a: 2 })]
    )
    expect(entries[0]?.id).toBe('2')
  })

  it('shows the stored rows alone without a live read', () => {
    expect(
      snapshotEntries(undefined, [row('1', '2026-12-15T15:00:00.000Z', {})])
    ).toHaveLength(1)
  })
})
