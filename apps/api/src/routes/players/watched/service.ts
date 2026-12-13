import type { ServerGrant } from '@ormod/auth'
import { canOnServer } from '@ormod/auth'
import type { DbClient, SQL } from '@ormod/database'
import { and, eq, ilike, or, server, watchedPlayer } from '@ormod/database'
import { assertPlayer } from '#lib/assert-player.js'
import { assertServers } from '#lib/assert-server.js'
import {
  PermissionDenied,
  PlayerAlreadyWatched,
  WatchNotFound,
} from '#lib/errors.js'
import { escapeLike, paginate } from '#lib/paginate.js'
import type { Handler } from '#lib/server.js'
import { toWire } from '#lib/wire.js'
import type {
  getWatchedPlayerSchema,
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

// an empty list is every server of the community
const assertOperate = async (
  db: DbClient,
  organizationId: string,
  grants: ServerGrant[],
  serverIds: string[]
): Promise<void> => {
  const covered =
    serverIds.length > 0
      ? serverIds
      : (
          await db
            .select({ id: server.id })
            .from(server)
            .where(eq(server.organizationId, organizationId))
        ).map((row) => {
          return row.id
        })
  for (const id of covered) {
    if (!canOnServer(grants, { server: ['operate'] }, id)) {
      throw new PermissionDenied()
    }
  }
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

export const getWatchedPlayer: Handler<typeof getWatchedPlayerSchema> = async (
  request
) => {
  const [row] = await request.server.db
    .select(columns)
    .from(watchedPlayer)
    .where(ownWatch(request.member.organizationId, request.params.steamId))
  if (!row) throw new WatchNotFound()
  return toWire(row)
}

export const watchPlayer: Handler<typeof watchPlayerSchema> = async (
  request,
  reply
) => {
  const { db } = request.server
  const { organizationId, userId, grants } = request.member
  await assertPlayer(db, organizationId, request.body.steamId)
  await assertServers(db, organizationId, request.body.serverIds)
  await assertOperate(db, organizationId, grants, request.body.serverIds)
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
  const { organizationId, grants } = request.member
  const where = ownWatch(organizationId, request.params.steamId)
  const [current] = await db.select(columns).from(watchedPlayer).where(where)
  if (!current) throw new WatchNotFound()
  await assertOperate(db, organizationId, grants, current.serverIds)
  if (request.body.serverIds) {
    await assertServers(db, organizationId, request.body.serverIds)
    await assertOperate(db, organizationId, grants, request.body.serverIds)
  }
  // an empty body would make drizzle build an update with no columns
  if (Object.keys(request.body).length === 0) return toWire(current)
  const [row] = await db
    .update(watchedPlayer)
    .set(request.body)
    .where(where)
    .returning(columns)
  return toWire(row!)
}

export const unwatchPlayer: Handler<typeof unwatchPlayerSchema> = async (
  request,
  reply
) => {
  const { db } = request.server
  const { organizationId, grants } = request.member
  const where = ownWatch(organizationId, request.params.steamId)
  const [current] = await db.select(columns).from(watchedPlayer).where(where)
  if (!current) throw new WatchNotFound()
  await assertOperate(db, organizationId, grants, current.serverIds)
  await db.delete(watchedPlayer).where(where)
  return reply.code(204).send()
}
