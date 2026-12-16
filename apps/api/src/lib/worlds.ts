import type { DbClient, SQL } from '@ormod/database'
import {
  and,
  desc,
  eq,
  lte,
  playerDeath,
  serverWorld,
  sql,
} from '@ormod/database'

// the world of a death is the newest one wiped at or before it, and a death
// with no known world counts
export const diedOnSeed = (
  db: Pick<DbClient, 'select'>,
  seed: string | null
): SQL | undefined => {
  if (seed === null) return
  const world = db
    .select({ seed: serverWorld.seed })
    .from(serverWorld)
    .where(
      and(
        eq(serverWorld.serverId, playerDeath.serverId),
        lte(serverWorld.wipedAt, playerDeath.occurredAt)
      )
    )
    .orderBy(desc(serverWorld.wipedAt))
    .limit(1)
  return sql`coalesce(${world}, ${seed}) = ${seed}`
}
