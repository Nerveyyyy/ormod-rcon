import { isDeepStrictEqual } from 'node:util'
import type { DbClient } from '@ormod/database'
import { and, desc, eq, playerSnapshot } from '@ormod/database'

export type SnapshotKind = Exclude<
  typeof playerSnapshot.$inferInsert.kind,
  'party'
>

interface StoreOptions {
  polled?: boolean
  requestedByUserId?: string
}

// each combat log line starts with its age in seconds, which changes on every read
const withoutAge = (data: unknown): unknown => {
  const { lines, ...rest } = data as { lines: string[] }
  return {
    ...rest,
    lines: lines.map((line) => {
      return line.slice(line.indexOf('\t') + 1)
    }),
  }
}

const comparable = (kind: SnapshotKind, data: unknown): unknown => {
  return kind === 'combatlog' ? withoutAge(data) : data
}

// Adds a row only when the data differs from the latest one stored for the
// player and kind. Key order does not matter.
export const storeSnapshot = async (
  db: DbClient,
  serverId: string,
  steamId: string,
  kind: SnapshotKind,
  data: unknown,
  { polled = false, requestedByUserId }: StoreOptions = {}
): Promise<void> => {
  const [latest] = await db
    .select({ data: playerSnapshot.data })
    .from(playerSnapshot)
    .where(
      and(
        eq(playerSnapshot.serverId, serverId),
        eq(playerSnapshot.steamId, steamId),
        eq(playerSnapshot.kind, kind)
      )
    )
    .orderBy(desc(playerSnapshot.createdAt), desc(playerSnapshot.id))
    .limit(1)
  if (
    latest &&
    isDeepStrictEqual(
      comparable(kind, latest.data),
      comparable(kind, JSON.parse(JSON.stringify(data)))
    )
  ) {
    return
  }
  await db
    .insert(playerSnapshot)
    .values({ serverId, steamId, kind, data, polled, requestedByUserId })
}
