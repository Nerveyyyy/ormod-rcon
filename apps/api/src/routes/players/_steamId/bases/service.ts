import { serversWhere } from '@ormod/auth'
import { and, asc, base, baseAuth, eq, inArray, player } from '@ormod/database'
import { assertPlayer } from '#lib/assert-player.js'
import { assertServer, orgServers } from '#lib/assert-server.js'
import { paginate } from '#lib/paginate.js'
import type { Handler } from '#lib/server.js'
import { toWire } from '#lib/wire.js'
import type { listPlayerBasesSchema } from './schemas.js'

export const listPlayerBases: Handler<typeof listPlayerBasesSchema> = async (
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
      sortColumns: { lastSeenAt: base.lastSeenAt },
      idColumn: base.id,
      where: and(
        inArray(base.serverId, orgServers(db, organizationId)),
        visible ? inArray(base.serverId, visible) : undefined,
        serverId ? eq(base.serverId, serverId) : undefined,
        inArray(
          base.id,
          db
            .select({ id: baseAuth.baseId })
            .from(baseAuth)
            .where(eq(baseAuth.steamId, steamId))
        )
      ),
    },
    ({ where, orderBy, limit }) => {
      return db
        .select()
        .from(base)
        .where(where)
        .orderBy(...orderBy)
        .limit(limit)
    }
  )
  const rows =
    items.length === 0
      ? []
      : await db
          .select({
            baseId: baseAuth.baseId,
            steamId: baseAuth.steamId,
            name: player.name,
            owner: baseAuth.owner,
            inferred: baseAuth.inferred,
            authorizedAt: baseAuth.authorizedAt,
            removedAt: baseAuth.removedAt,
            removeReason: baseAuth.removeReason,
          })
          .from(baseAuth)
          .leftJoin(
            player,
            and(
              eq(player.organizationId, organizationId),
              eq(player.steamId, baseAuth.steamId)
            )
          )
          .where(
            inArray(
              baseAuth.baseId,
              items.map((item) => {
                return item.id
              })
            )
          )
          .orderBy(asc(baseAuth.authorizedAt))
  return {
    items: items.map((item) => {
      return {
        ...toWire(item),
        auths: rows
          .filter((row) => {
            return row.baseId === item.id
          })
          .map(({ baseId: _baseId, ...auth }) => {
            return toWire(auth)
          }),
      }
    }),
    nextCursor,
  }
}
