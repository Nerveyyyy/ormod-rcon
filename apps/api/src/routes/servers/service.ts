import { randomUUIDv7 } from 'node:crypto'
import type { ServerGrant, ServerRole } from '@ormod/auth'
import { roleOn, serversWhere } from '@ormod/auth'
import type { DbClient, SQL } from '@ormod/database'
import {
  and,
  eq,
  ilike,
  inArray,
  isUniqueViolation,
  or,
  schedule,
  server,
  sql,
  webhookRule,
} from '@ormod/database'
import { ownServer } from '#lib/assert-server.js'
import { ServerExists, ServerNotFound } from '#lib/errors.js'
import { escapeLike, paginate } from '#lib/paginate.js'
import type { ConnectionStatus } from '#lib/schemas.js'
import type { Handler } from '#lib/server.js'
import type { RconManager } from '#rcon/manager.js'
import type {
  createServerSchema,
  deleteServerSchema,
  getServerSchema,
  listServersSchema,
  Server,
  updateServerSchema,
} from './schemas.js'

const COLUMNS = {
  id: server.id,
  name: server.name,
  host: server.host,
  port: server.port,
  secure: server.secure,
  enabled: server.enabled,
  maxPlayers: server.maxPlayers,
  reportedName: server.reportedName,
  reportedVersion: server.reportedVersion,
  createdAt: server.createdAt,
  updatedAt: server.updatedAt,
}

type Row = Pick<typeof server.$inferSelect, keyof typeof COLUMNS>

// explicit fields, because create and update hand in the full row
const toServer = (
  row: Row,
  status: ConnectionStatus,
  role: ServerRole
): Server => {
  return {
    id: row.id,
    name: row.name,
    host: row.host,
    port: row.port,
    secure: row.secure,
    enabled: row.enabled,
    maxPlayers: row.maxPlayers,
    reportedName: row.reportedName,
    reportedVersion: row.reportedVersion,
    status,
    role,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

export const listServers: Handler<typeof listServersSchema> = async (
  request
) => {
  const { db, rcon } = request.server
  const { grants } = request.member
  const query = request.query
  const filters: (SQL | undefined)[] = [
    eq(server.organizationId, request.member.organizationId),
  ]
  const visible = serversWhere(grants, { server: ['read'] })
  if (visible) filters.push(inArray(server.id, visible))
  if (query.secure !== undefined) filters.push(eq(server.secure, query.secure))
  if (query.q) {
    const pattern = `%${escapeLike(query.q)}%`
    filters.push(or(ilike(server.name, pattern), ilike(server.host, pattern)))
  }

  const { items, nextCursor } = await paginate(
    query,
    {
      sortColumns: {
        name: server.name,
        host: server.host,
        port: server.port,
        createdAt: server.createdAt,
      },
      idColumn: server.id,
      where: and(...filters),
    },
    ({ where, orderBy, limit }) => {
      return db
        .select(COLUMNS)
        .from(server)
        .where(where)
        .orderBy(...orderBy)
        .limit(limit)
    }
  )
  return {
    items: items.map((row) => {
      return toServer(row, rcon.status(row.id), roleOn(grants, row.id)!)
    }),
    nextCursor,
  }
}

const findServer = async (
  db: DbClient,
  rcon: RconManager,
  organizationId: string,
  serverId: string,
  grants: ServerGrant[]
): Promise<Server> => {
  const [row] = await db
    .select(COLUMNS)
    .from(server)
    .where(ownServer(organizationId, serverId))
  if (!row) throw new ServerNotFound()
  return toServer(row, rcon.status(row.id), roleOn(grants, row.id)!)
}

export const getServer: Handler<typeof getServerSchema> = async (request) => {
  const { db, rcon } = request.server
  return findServer(
    db,
    rcon,
    request.member.organizationId,
    request.params.serverId,
    request.member.grants
  )
}

export const createServer: Handler<typeof createServerSchema> = async (
  request,
  reply
) => {
  const { db, encrypter, rcon } = request.server
  const { password, ...body } = request.body
  const id = randomUUIDv7()
  try {
    const [row] = await db
      .insert(server)
      .values({
        ...body,
        id,
        organizationId: request.member.organizationId,
        password: encrypter.encrypt(password, id),
      })
      .returning()
    await rcon.create(row!)
    return reply
      .code(201)
      .send(toServer(row!, rcon.status(id), roleOn(request.member.grants, id)!))
  } catch (err) {
    if (isUniqueViolation(err)) throw new ServerExists()
    throw err
  }
}

export const updateServer: Handler<typeof updateServerSchema> = async (
  request
) => {
  const { db, encrypter, rcon } = request.server
  const { organizationId, grants } = request.member
  const { serverId } = request.params
  const { password, ...body } = request.body
  const values = {
    ...body,
    ...(password === undefined
      ? {}
      : { password: encrypter.encrypt(password, serverId) }),
  }
  if (Object.keys(values).length === 0) {
    return findServer(db, rcon, organizationId, serverId, grants)
  }
  try {
    const [row] = await db
      .update(server)
      .set(values)
      .where(ownServer(organizationId, serverId))
      .returning()
    if (!row) throw new ServerNotFound()
    rcon.update(row)
    return toServer(row, rcon.status(serverId), roleOn(grants, serverId)!)
  } catch (err) {
    if (isUniqueViolation(err)) throw new ServerExists()
    throw err
  }
}

export const deleteServer: Handler<typeof deleteServerSchema> = async (
  request
) => {
  const { db, rcon } = request.server
  const { organizationId, grants } = request.member
  const { serverId } = request.params
  const current = await findServer(db, rcon, organizationId, serverId, grants)
  const rows = await db.transaction(async (tx) => {
    const deleted = await tx
      .delete(server)
      .where(ownServer(organizationId, serverId))
      .returning({ id: server.id })
    if (deleted[0]) {
      for (const table of [webhookRule, schedule]) {
        await tx
          .update(table)
          .set({
            serverIds: sql`array_remove(${table.serverIds}, ${serverId})`,
          })
          .where(eq(table.organizationId, organizationId))
      }
    }
    return deleted
  })
  if (!rows[0]) throw new ServerNotFound()
  await rcon.delete(serverId)
  return current
}
