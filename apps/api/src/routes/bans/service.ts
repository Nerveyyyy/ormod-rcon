import type { DbClient, SQL } from '@ormod/database'
import {
  and,
  ban,
  banServer,
  eq,
  ilike,
  inArray,
  isNotNull,
  isNull,
  server,
} from '@ormod/database'
import type { z } from 'zod'
import type { Handler } from '../../app.js'
import {
  BanAlreadyLifted,
  BanNotFound,
  ServerNotFound,
} from '../../lib/errors.js'
import { escapeLike, paginate } from '../../lib/paginate.js'
import { activeOn, attempt, coversServer } from '../../rcon/bans.js'
import type {
  Ban,
  BanPage,
  BanParams,
  CreateBanBody,
  LiftBanBody,
  ListBansQuery,
} from './schemas.js'

type BanWithServers = typeof ban.$inferSelect & { serverIds: string[] }

const banServerIds = async (
  db: DbClient,
  banIds: string[]
): Promise<Map<string, string[]>> => {
  const ids = new Map<string, string[]>()
  if (banIds.length === 0) return ids
  const rows = await db
    .select()
    .from(banServer)
    .where(inArray(banServer.banId, banIds))
  for (const row of rows) {
    ids.set(row.banId, [...(ids.get(row.banId) ?? []), row.serverId])
  }
  return ids
}

const toBan = (row: BanWithServers): Ban => {
  return {
    id: row.id,
    type: row.type,
    steamId: row.steamId,
    reason: row.reason,
    scope: row.scope,
    source: row.source,
    serverIds: row.serverIds,
    createdByUserId: row.createdByUserId,
    liftedAt: row.liftedAt?.toISOString() ?? null,
    liftedByUserId: row.liftedByUserId,
    liftReason: row.liftReason,
    createdAt: row.createdAt.toISOString(),
  }
}

export const listBans: Handler<{
  querystring: typeof ListBansQuery
  response: { 200: typeof BanPage }
}> = async (request) => {
  const { db } = request.server
  const query = request.query
  const filters: (SQL | undefined)[] = [
    eq(ban.organizationId, request.organizationId!),
  ]
  if (query.active !== undefined) {
    filters.push(query.active ? isNull(ban.liftedAt) : isNotNull(ban.liftedAt))
  }
  if (query.steamId) filters.push(eq(ban.steamId, query.steamId))
  if (query.source) filters.push(eq(ban.source, query.source))
  if (query.serverId) filters.push(coversServer(query.serverId))
  if (query.q) filters.push(ilike(ban.reason, `%${escapeLike(query.q)}%`))

  const { items, nextCursor } = await paginate(
    query,
    {
      sortColumns: { createdAt: ban.createdAt },
      idColumn: ban.id,
      where: and(...filters),
    },
    ({ where, orderBy, limit }) => {
      return db
        .select()
        .from(ban)
        .where(where)
        .orderBy(...orderBy)
        .limit(limit)
    }
  )
  const serverIds = await banServerIds(
    db,
    items.map((row) => {
      return row.id
    })
  )
  return {
    items: items.map((row) => {
      return toBan({ ...row, serverIds: serverIds.get(row.id) ?? [] })
    }),
    nextCursor,
  }
}

export const getBan: Handler<{
  params: typeof BanParams
  response: { 200: typeof Ban }
}> = async (request) => {
  const { db } = request.server
  const [row] = await db
    .select()
    .from(ban)
    .where(
      and(
        eq(ban.id, request.params.banId),
        eq(ban.organizationId, request.organizationId!)
      )
    )
  if (!row) throw new BanNotFound()
  const serverIds = await banServerIds(db, [row.id])
  return toBan({ ...row, serverIds: serverIds.get(row.id) ?? [] })
}

export const banPlayer: Handler<{
  body: typeof CreateBanBody
  response: { 201: typeof Ban }
}> = async (request, reply) => {
  const { db, rcon, log } = request.server
  const organizationId = request.organizationId!
  const { steamId, reason, scope } = request.body
  const serverIds = [...new Set(request.body.serverIds ?? [])]

  if (serverIds.length > 0) {
    const own = await db
      .select({ id: server.id })
      .from(server)
      .where(
        and(
          eq(server.organizationId, organizationId),
          inArray(server.id, serverIds)
        )
      )
    if (own.length !== serverIds.length) throw new ServerNotFound()
  }

  const row = await db.transaction(async (tx) => {
    const [created] = await tx
      .insert(ban)
      .values({
        organizationId,
        type: 'player',
        steamId,
        reason,
        scope,
        source: 'panel',
        createdByUserId: request.user!.id,
      })
      .returning()
    if (serverIds.length > 0) {
      await tx.insert(banServer).values(
        serverIds.map((serverId) => {
          return { banId: created!.id, serverId }
        })
      )
    }
    return created!
  })

  const targets = rcon.online(organizationId).filter((entry) => {
    return scope === 'all' || serverIds.includes(entry.serverId)
  })
  await Promise.all(
    targets.map((entry) => {
      return attempt(log, entry.serverId, 'send ban', () => {
        return entry.rcon.bans.add(steamId, reason)
      })
    })
  )
  return reply.code(201).send(toBan({ ...row, serverIds }))
}

export const liftBan: Handler<{
  params: typeof BanParams
  body: z.ZodOptional<z.ZodNullable<typeof LiftBanBody>>
  response: { 200: typeof Ban }
}> = async (request) => {
  const { db, rcon, log } = request.server
  const organizationId = request.organizationId!
  const { banId } = request.params

  const [found] = await db
    .select({ id: ban.id })
    .from(ban)
    .where(and(eq(ban.id, banId), eq(ban.organizationId, organizationId)))
  if (!found) throw new BanNotFound()
  const [row] = await db
    .update(ban)
    .set({
      liftedAt: new Date(),
      liftedByUserId: request.user!.id,
      liftReason: request.body?.reason ?? null,
    })
    .where(and(eq(ban.id, banId), isNull(ban.liftedAt)))
    .returning()
  if (!row) throw new BanAlreadyLifted()

  const serverIds = (await banServerIds(db, [banId])).get(banId) ?? []
  const steamId = row.steamId
  if (steamId === null) return toBan({ ...row, serverIds })

  const targets = rcon.online(organizationId).filter((entry) => {
    return row.scope === 'all' || serverIds.includes(entry.serverId)
  })
  await Promise.all(
    targets.map(async (entry) => {
      const [stillBanned] = await db
        .select({ id: ban.id })
        .from(ban)
        .where(activeOn(organizationId, entry.serverId, steamId))
        .limit(1)
      if (stillBanned) return
      await attempt(log, entry.serverId, 'send unban', () => {
        return entry.rcon.bans.remove(steamId)
      })
    })
  )
  return toBan({ ...row, serverIds })
}
