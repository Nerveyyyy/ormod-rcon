import { canOnServer, serversWhere } from '@ormod/auth'
import type { DbClient, SQL } from '@ormod/database'
import {
  alias,
  and,
  ban,
  banServer,
  eq,
  getTableColumns,
  ilike,
  inArray,
  isNotNull,
  isNull,
  player,
  server,
  sql,
  user,
} from '@ormod/database'
import type { FastifyBaseLogger } from 'fastify'
import type { Rcon } from 'ormod-rcon'
import {
  BanAlreadyLifted,
  BanNotFound,
  GameCommandFailed,
  PermissionDenied,
  PlayerAlreadyBanned,
  ServerNotFound,
  ServerOffline,
} from '#lib/errors.js'
import { escapeLike, paginate } from '#lib/paginate.js'
import type { Handler } from '#lib/server.js'
import { closeIfDone, lockPlayer } from '#rcon/bans.js'
import type { RconManager } from '#rcon/manager.js'
import type {
  Ban,
  banPlayerSchema,
  getBanSchema,
  liftBanSchema,
  listBansSchema,
} from './schemas.js'

type BanRow = typeof ban.$inferSelect & {
  name: string | null
  bannedByName: string | null
  liftedByName: string | null
}
type BanServerRow = typeof banServer.$inferSelect

const withServers = async (db: DbClient, rows: BanRow[]): Promise<Ban[]> => {
  const servers =
    rows.length === 0
      ? []
      : await db
          .select()
          .from(banServer)
          .where(
            inArray(
              banServer.banId,
              rows.map((row) => {
                return row.id
              })
            )
          )
          .orderBy(banServer.bannedAt)
  return rows.map((row) => {
    return {
      id: row.id,
      type: row.type,
      steamId: row.steamId,
      name: row.name,
      reason: row.reason,
      scope: row.scope,
      source: row.source,
      servers: servers
        .filter((entry) => {
          return entry.banId === row.id
        })
        .map((entry) => {
          return {
            serverId: entry.serverId,
            status: entry.liftedAt ? 'lifted' : 'active',
            reason: entry.reason,
            source: entry.source,
            bannedAt: entry.bannedAt.toISOString(),
            bannedByUserId: entry.bannedByUserId,
            liftedAt: entry.liftedAt?.toISOString() ?? null,
            liftedByUserId: entry.liftedByUserId,
            liftSource: entry.liftSource,
            liftReason: entry.liftReason,
          }
        }),
      createdByUserId: row.createdByUserId,
      bannedByName: row.bannedByName,
      liftedAt: row.liftedAt?.toISOString() ?? null,
      liftedByUserId: row.liftedByUserId,
      liftedByName: row.liftedByName,
      liftReason: row.liftReason,
      createdAt: row.createdAt.toISOString(),
    }
  })
}

const bannedBy = alias(user, 'banned_by')
const liftedBy = alias(user, 'lifted_by')

const selectBans = (db: DbClient) => {
  return db
    .select({
      ...getTableColumns(ban),
      name: player.name,
      bannedByName: bannedBy.name,
      liftedByName: liftedBy.name,
    })
    .from(ban)
    .leftJoin(
      player,
      and(
        eq(player.organizationId, ban.organizationId),
        eq(player.steamId, ban.steamId)
      )
    )
    .leftJoin(bannedBy, eq(bannedBy.id, ban.createdByUserId))
    .leftJoin(liftedBy, eq(liftedBy.id, ban.liftedByUserId))
}

const onServers = (db: DbClient, serverIds: string[]) => {
  return inArray(
    ban.id,
    db
      .select({ id: banServer.banId })
      .from(banServer)
      .where(inArray(banServer.serverId, serverIds))
  )
}

const loadBan = async (db: DbClient, banId: string): Promise<Ban> => {
  const [row] = await selectBans(db).where(eq(ban.id, banId))
  const [loaded] = await withServers(db, [row!])
  return loaded!
}

// Returns the rows whose server did not take the command.
const sendEach = async (
  log: FastifyBaseLogger,
  rows: BanServerRow[],
  online: Map<string, Rcon>,
  run: (rcon: Rcon, row: BanServerRow) => Promise<unknown>
): Promise<BanServerRow[]> => {
  const failed = await Promise.all(
    rows.map(async (row) => {
      try {
        await run(online.get(row.serverId)!, row)
        return null
      } catch (err) {
        log.warn({ err, serverId: row.serverId }, 'ban command failed')
        return row
      }
    })
  )
  return failed.filter((row) => {
    return row !== null
  })
}

const onlineIn = (
  rcon: RconManager,
  organizationId: string
): Map<string, Rcon> => {
  return new Map(
    rcon.online(organizationId).map((entry) => {
      return [entry.serverId, entry.rcon]
    })
  )
}

export const listBans: Handler<typeof listBansSchema> = async (request) => {
  const { db } = request.server
  const query = request.query
  const filters: (SQL | undefined)[] = [
    eq(ban.organizationId, request.member.organizationId),
  ]
  if (query.active !== undefined) {
    filters.push(query.active ? isNull(ban.liftedAt) : isNotNull(ban.liftedAt))
  }
  if (query.steamId) filters.push(eq(ban.steamId, query.steamId))
  if (query.source) filters.push(eq(ban.source, query.source))
  if (query.serverId) {
    filters.push(
      sql`exists (select 1 from ${banServer} where ${banServer.banId} = ${ban.id} and ${banServer.serverId} = ${query.serverId})`
    )
  }
  if (query.q) filters.push(ilike(ban.reason, `%${escapeLike(query.q)}%`))
  const visible = serversWhere(request.member.grants, { ban: ['read'] })
  if (visible) filters.push(onServers(db, visible))

  const { items, nextCursor } = await paginate(
    query,
    {
      sortColumns: { createdAt: ban.createdAt },
      idColumn: ban.id,
      where: and(...filters),
    },
    ({ where, orderBy, limit }) => {
      return selectBans(db)
        .where(where)
        .orderBy(...orderBy)
        .limit(limit)
    }
  )
  return { items: await withServers(db, items), nextCursor }
}

export const getBan: Handler<typeof getBanSchema> = async (request) => {
  const { db } = request.server
  const visible = serversWhere(request.member.grants, { ban: ['read'] })
  const [row] = await selectBans(db).where(
    and(
      eq(ban.id, request.params.banId),
      eq(ban.organizationId, request.member.organizationId),
      visible ? onServers(db, visible) : undefined
    )
  )
  if (!row) throw new BanNotFound()
  const [loaded] = await withServers(db, [row])
  return loaded!
}

export const banPlayer: Handler<typeof banPlayerSchema> = async (
  request,
  reply
) => {
  const { db, live, log, rcon } = request.server
  const { organizationId, userId, grants } = request.member
  const { steamId, reason, scope } = request.body
  const serverIds = [...new Set(request.body.serverIds ?? [])]

  const wanted = await db
    .select({ id: server.id })
    .from(server)
    .where(
      and(
        eq(server.organizationId, organizationId),
        scope === 'servers' ? inArray(server.id, serverIds) : undefined
      )
    )
  if (scope === 'servers' && wanted.length !== serverIds.length) {
    throw new ServerNotFound()
  }
  for (const row of wanted) {
    if (!canOnServer(grants, { ban: ['create'] }, row.id)) {
      throw new PermissionDenied()
    }
  }
  const online = onlineIn(rcon, organizationId)
  const offline = wanted.filter((row) => {
    return !online.has(row.id)
  })
  const targets = wanted.filter((row) => {
    return online.has(row.id)
  })
  if (targets.length === 0) throw new ServerOffline()

  // rows go in before the commands, so the game's echo finds them
  const { banId, rows } = await db.transaction(async (tx) => {
    await lockPlayer(tx, organizationId, steamId)
    const [created] = await tx
      .insert(ban)
      .values({
        organizationId,
        type: 'player',
        steamId,
        reason,
        scope,
        source: 'panel',
        createdByUserId: userId,
      })
      .returning({ id: ban.id })
    const rows = await tx
      .insert(banServer)
      .values(
        targets.map((target) => {
          return {
            banId: created!.id,
            serverId: target.id,
            steamId,
            reason,
            source: 'panel' as const,
            bannedByUserId: userId,
          }
        })
      )
      .onConflictDoNothing()
      .returning()
    if (rows.length === 0) throw new PlayerAlreadyBanned()
    return { banId: created!.id, rows }
  })

  const failed = await sendEach(log, rows, online, (game) => {
    return game.bans.add(steamId, reason)
  })
  // the one place rows are deleted: those bans never reached the game
  if (failed.length === rows.length) {
    await db.delete(ban).where(eq(ban.id, banId))
    throw new GameCommandFailed()
  }
  if (failed.length > 0) {
    await db.delete(banServer).where(
      inArray(
        banServer.id,
        failed.map((row) => {
          return row.id
        })
      )
    )
  }
  live.emit('moderation', {
    organizationId,
    kind: 'ban',
    steamId,
    reason,
    serverIds: rows
      .filter((row) => {
        return !failed.includes(row)
      })
      .map((row) => {
        return row.serverId
      }),
  })
  return reply.code(201).send({
    ...(await loadBan(db, banId)),
    failedServerIds: [
      ...offline.map((row) => {
        return row.id
      }),
      ...failed.map((row) => {
        return row.serverId
      }),
    ],
  })
}

export const liftBan: Handler<typeof liftBanSchema> = async (request) => {
  const { db, log, rcon } = request.server
  const { organizationId, userId, grants } = request.member
  const liftReason = request.body?.reason ?? null
  const { banId } = request.params

  const [found] = await db
    .select({ id: ban.id })
    .from(ban)
    .where(and(eq(ban.id, banId), eq(ban.organizationId, organizationId)))
  if (!found) throw new BanNotFound()
  const active = await db
    .select()
    .from(banServer)
    .where(and(eq(banServer.banId, banId), isNull(banServer.liftedAt)))
  if (active.length === 0) throw new BanAlreadyLifted()
  for (const row of active) {
    if (!canOnServer(grants, { ban: ['lift'] }, row.serverId)) {
      throw new PermissionDenied()
    }
  }

  const online = onlineIn(rcon, organizationId)
  const offline = active.filter((row) => {
    return !online.has(row.serverId)
  })
  const reachable = active.filter((row) => {
    return online.has(row.serverId)
  })
  if (reachable.length === 0) throw new ServerOffline()
  // marked before the commands, so the game's echo finds nothing to lift
  const marked =
    reachable.length === 0
      ? []
      : await db
          .update(banServer)
          .set({
            liftedAt: new Date(),
            liftedByUserId: userId,
            liftSource: 'panel',
            liftReason,
          })
          .where(
            and(
              inArray(
                banServer.id,
                reachable.map((row) => {
                  return row.id
                })
              ),
              isNull(banServer.liftedAt)
            )
          )
          .returning()
  const failed = await sendEach(log, marked, online, (game, row) => {
    return game.bans.remove(row.steamId)
  })
  if (failed.length > 0) {
    await db
      .update(banServer)
      .set({
        liftedAt: null,
        liftedByUserId: null,
        liftSource: null,
        liftReason: null,
      })
      .where(
        inArray(
          banServer.id,
          failed.map((row) => {
            return row.id
          })
        )
      )
  }
  if (failed.length < marked.length) {
    await db.transaction(async (tx) => {
      await lockPlayer(tx, organizationId, active[0]!.steamId)
      await closeIfDone(tx, banId, { liftedByUserId: userId, liftReason })
    })
  }
  return {
    ...(await loadBan(db, banId)),
    failedServerIds: [
      ...offline.map((row) => {
        return row.serverId
      }),
      ...failed.map((row) => {
        return row.serverId
      }),
    ],
  }
}
