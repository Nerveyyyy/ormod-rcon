import { serversWhere } from '@ormod/auth'
import { and, eq, inArray, or, playerHit } from '@ormod/database'
import { assertPlayer } from '#lib/assert-player.js'
import { assertServer, orgServers } from '#lib/assert-server.js'
import { paginate } from '#lib/paginate.js'
import type { Handler } from '#lib/server.js'
import { toWire } from '#lib/wire.js'
import type { listPlayerHitsSchema } from './schemas.js'

export const listPlayerHits: Handler<typeof listPlayerHitsSchema> = async (
  request
) => {
  const { db } = request.server
  const { organizationId, grants } = request.member
  const { steamId } = request.params
  const { serverId } = request.query
  await assertPlayer(db, organizationId, steamId)
  if (serverId) await assertServer(db, organizationId, serverId)
  const visible = serversWhere(grants, { server: ['read'] })
  const { items, nextCursor } = await paginate(
    request.query,
    {
      sortColumns: { occurredAt: playerHit.occurredAt },
      idColumn: playerHit.id,
      where: and(
        inArray(playerHit.serverId, orgServers(db, organizationId)),
        visible ? inArray(playerHit.serverId, visible) : undefined,
        serverId ? eq(playerHit.serverId, serverId) : undefined,
        or(
          eq(playerHit.shooterSteamId, steamId),
          eq(playerHit.targetSteamId, steamId)
        )
      ),
    },
    ({ where, orderBy, limit }) => {
      return db
        .select()
        .from(playerHit)
        .where(where)
        .orderBy(...orderBy)
        .limit(limit)
    }
  )
  return { items: items.map(toWire), nextCursor }
}
