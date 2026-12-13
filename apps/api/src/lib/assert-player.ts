import type { DbClient } from '@ormod/database'
import { and, eq, player } from '@ormod/database'
import { PlayerNotFound } from './errors.js'

export const assertPlayer = async (
  db: DbClient,
  organizationId: string,
  steamId: string
): Promise<void> => {
  const [row] = await db
    .select({ id: player.id })
    .from(player)
    .where(
      and(
        eq(player.organizationId, organizationId),
        eq(player.steamId, steamId)
      )
    )
  if (!row) throw new PlayerNotFound()
}
