export interface SnapshotEntry<T> {
  id: string
  takenAt: string
  // when these values were first stored, older than takenAt for a live read
  // that found nothing new
  since: string
  // taken by the watch timer
  polled: boolean
  data: T
}

interface Row<T> {
  id: string
  createdAt: string
  polled: boolean
  data: T
}

// postgres reorders object keys, the live answer keeps the game's order
const canonical = (value: unknown): string => {
  return JSON.stringify(value, (_key, item: unknown) => {
    if (item === null || typeof item !== 'object' || Array.isArray(item)) {
      return item
    }
    return Object.fromEntries(
      Object.entries(item).sort(([a], [b]) => {
        return a < b ? -1 : 1
      })
    )
  })
}

// Newest first, the live read included. The api stores a read only when it
// differs, so the row it stored, or the one it matched, folds into the read.
export const snapshotEntries = <T>(
  live: { fetchedAt: string; data: T } | undefined,
  rows: Row<T>[]
): SnapshotEntry<T>[] => {
  const stored = rows.map((row) => {
    return {
      id: row.id,
      takenAt: row.createdAt,
      since: row.createdAt,
      polled: row.polled,
      data: row.data,
    }
  })
  if (!live) return stored
  const text = canonical(live.data)
  const [first] = stored
  const same = first && canonical(first.data) === text ? first : undefined
  return [
    {
      id: 'live',
      takenAt: live.fetchedAt,
      since: same?.since ?? live.fetchedAt,
      polled: false,
      data: live.data,
    },
    ...(same ? stored.slice(1) : stored),
  ].sort((a, b) => {
    return b.takenAt.localeCompare(a.takenAt)
  })
}
