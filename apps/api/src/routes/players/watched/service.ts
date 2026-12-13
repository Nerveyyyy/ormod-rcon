import type { SQL } from '@ormod/database'
import { and, eq, ilike, or, watchedPlayer } from '@ormod/database'
import { assertPlayer } from '../../../lib/assert-player.js'
import { assertServers } from '../../../lib/assert-server.js'
import { PlayerAlreadyWatched, WatchNotFound } from '../../../lib/errors.js'
import { escapeLike, paginate } from '../../../lib/paginate.js'
import type { Handler } from '../../../lib/server.js'
import { toWire } from '../../../lib/wire.js'
import type {
  listWatchedPlayersSchema,
  unwatchPlayerSchema,
  updateWatchedPlayerSchema,
  watchPlayerSchema,
} from './schemas.js'

const columns = {
  steamId: watchedPlayer.steamId,
  reason: watchedPlayer.reason,
  serverIds: watchedPlayer.serverIds,
  addedByUserId: watchedPlayer.addedByUserId,
  createdAt: watchedPlayer.createdAt,
}

const ownWatch = (organizationId: string, steamId: string) => {
  return and(
    eq(watchedPlayer.organizationId, organizationId),
    eq(watchedPlayer.steamId, steamId)
  )
}

export const listWatchedPlayers: Handler<
  typeof listWatchedPlayersSchema
> = async (request) => {
  const { db } = request.server
  const { q } = request.query
  const filters: (SQL | undefined)[] = [
    eq(watchedPlayer.organizationId, request.member.organizationId),
  ]
  if (q) {
    const text = `%${escapeLike(q)}%`
    filters.push(
      or(ilike(watchedPlayer.steamId, text), ilike(watchedPlayer.reason, text))
    )
  }
  const { items, nextCursor } = await paginate(
    request.query,
    {
      sortColumns: {
        createdAt: watchedPlayer.createdAt,
        steamId: watchedPlayer.steamId,
      },
      idColumn: watchedPlayer.id,
      where: and(...filters),
    },
    ({ where, orderBy, limit }) => {
      return (
        db
          // the serializer drops the id, the page cursor needs it
          .select({ id: watchedPlayer.id, ...columns })
          .from(watchedPlayer)
          .where(where)
          .orderBy(...orderBy)
          .limit(limit)
      )
    }
  )
  return { items: items.map(toWire), nextCursor }
}

export const watchPlayer: Handler<typeof watchPlayerSchema> = async (
  request,
  reply
) => {
  const { db } = request.server
  const { organizationId, userId } = request.member
  await assertPlayer(db, organizationId, request.body.steamId)
  await assertServers(db, organizationId, request.body.serverIds)
  const [row] = await db
    .insert(watchedPlayer)
    .values({ ...request.body, organizationId, addedByUserId: userId })
    .onConflictDoNothing()
    .returning(columns)
  if (!row) throw new PlayerAlreadyWatched()
  return reply.code(201).send(toWire(row))
}

export const updateWatchedPlayer: Handler<
  typeof updateWatchedPlayerSchema
> = async (request) => {
  const { db } = request.server
  const { organizationId } = request.member
  const { steamId } = request.params
  if (request.body.serverIds) {
    await assertServers(db, organizationId, request.body.serverIds)
  }
  const where = ownWatch(organizationId, steamId)
  // an empty body would make drizzle build an update with no columns
  const query =
    Object.keys(request.body).length === 0
      ? db.select(columns).from(watchedPlayer).where(where)
      : db
          .update(watchedPlayer)
          .set(request.body)
          .where(where)
          .returning(columns)
  const [row] = await query
  if (!row) throw new WatchNotFound()
  return toWire(row)
}

export const unwatchPlayer: Handler<typeof unwatchPlayerSchema> = async (
  request,
  reply
) => {
  const { organizationId } = request.member
  const deleted = await request.server.db
    .delete(watchedPlayer)
    .where(ownWatch(organizationId, request.params.steamId))
    .returning({ id: watchedPlayer.id })
  if (deleted.length === 0) throw new WatchNotFound()
  return reply.code(204).send()
}
