import { randomUUIDv7 } from 'node:crypto'
import {
  and,
  eq,
  ilike,
  isUniqueViolation,
  or,
  type SQL,
  server,
} from '@ormod/database'
import type { ZodTypeProvider } from '@fastify/type-provider-zod'
import type {
  ContextConfigDefault,
  FastifyInstance,
  FastifySchema,
  RawReplyDefaultExpression,
  RawRequestDefaultExpression,
  RawServerDefault,
  RouteGenericInterface,
  RouteHandlerMethod,
} from 'fastify'
import type { z } from 'zod'
import { ServerExists, ServerNotFound } from '../../lib/errors.js'
import { paginate } from '../../lib/paginate.js'
import {
  deleteSeries,
  ensureSeries,
  retentionOf,
} from '../../lib/timeseries.js'
import type {
  ConnectionStatus,
  CreateServerBody,
  ListServersQuery,
  Server,
  ServerPage,
  ServerParams,
  UpdateServerBody,
} from './schemas.js'

type Handler<Schema extends FastifySchema> = RouteHandlerMethod<
  RawServerDefault,
  RawRequestDefaultExpression,
  RawReplyDefaultExpression,
  RouteGenericInterface,
  ContextConfigDefault,
  Schema,
  ZodTypeProvider
>

const columns = {
  id: server.id,
  name: server.name,
  host: server.host,
  port: server.port,
  secure: server.secure,
  enabled: server.enabled,
  createdAt: server.createdAt,
  updatedAt: server.updatedAt,
}

type Row = Pick<typeof server.$inferSelect, keyof typeof columns>

// explicit fields, because create and update hand in the full row
const toServer = (row: Row, status: ConnectionStatus): Server => {
  return {
    id: row.id,
    name: row.name,
    host: row.host,
    port: row.port,
    secure: row.secure,
    enabled: row.enabled,
    status,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

const escapeLike = (value: string): string => {
  return value.replaceAll(/[\\%_]/g, '\\$&')
}

export const listServers: Handler<{
  querystring: typeof ListServersQuery
  response: { 200: typeof ServerPage }
}> = async (request) => {
  const { db } = request.server
  const query = request.query
  const filters: (SQL | undefined)[] = [
    eq(server.organizationId, request.organizationId!),
  ]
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
        .select(columns)
        .from(server)
        .where(where)
        .orderBy(...orderBy)
        .limit(limit)
    }
  )
  const { rcon } = request.server
  return {
    items: items.map((row) => toServer(row, rcon.status(row.id))),
    nextCursor,
  }
}

const findServer = async (
  fastify: FastifyInstance,
  organizationId: string,
  serverId: string
): Promise<Server> => {
  const { db, rcon } = fastify
  const [row] = await db
    .select(columns)
    .from(server)
    .where(
      and(eq(server.id, serverId), eq(server.organizationId, organizationId))
    )
  if (!row) throw new ServerNotFound()
  return toServer(row, rcon.status(row.id))
}

export const getServer: Handler<{
  params: typeof ServerParams
  response: { 200: typeof Server }
}> = async (request) => {
  return findServer(
    request.server,
    request.organizationId!,
    request.params.serverId
  )
}

export const createServer: Handler<{
  body: typeof CreateServerBody
  response: { 201: typeof Server }
}> = async (request, reply) => {
  const { db, encrypter, rcon, redis, config } = request.server
  const { password, ...body } = request.body
  const id = randomUUIDv7()
  try {
    const [row] = await db
      .insert(server)
      .values({
        ...body,
        id,
        organizationId: request.organizationId!,
        password: encrypter.encrypt(password, id),
      })
      .returning()
    try {
      await ensureSeries(redis, id, retentionOf(config))
    } catch (err) {
      // boot retries it, and the row is already saved
      request.log.error({ err, serverId: id }, 'could not create metric series')
    }
    rcon.add(row!)
    return reply.code(201).send(toServer(row!, rcon.status(id)))
  } catch (error) {
    if (isUniqueViolation(error)) throw new ServerExists()
    throw error
  }
}

export const updateServer: Handler<{
  params: typeof ServerParams
  body: typeof UpdateServerBody
  response: { 200: typeof Server }
}> = async (request) => {
  const { db, encrypter, rcon } = request.server
  const organizationId = request.organizationId!
  const { serverId } = request.params
  const { password, ...body } = request.body
  const values = {
    ...body,
    ...(password === undefined
      ? {}
      : { password: encrypter.encrypt(password, serverId) }),
  }
  if (Object.keys(values).length === 0) {
    return findServer(request.server, organizationId, serverId)
  }
  try {
    const [row] = await db
      .update(server)
      .set(values)
      .where(
        and(eq(server.id, serverId), eq(server.organizationId, organizationId))
      )
      .returning()
    if (!row) throw new ServerNotFound()
    rcon.update(row)
    return toServer(row, rcon.status(serverId))
  } catch (error) {
    if (isUniqueViolation(error)) throw new ServerExists()
    throw error
  }
}

export const deleteServer: Handler<{
  params: typeof ServerParams
  response: { 204: z.ZodUndefined }
}> = async (request, reply) => {
  const { serverId } = request.params
  const rows = await request.server.db
    .delete(server)
    .where(
      and(
        eq(server.id, serverId),
        eq(server.organizationId, request.organizationId!)
      )
    )
    .returning({ id: server.id })
  if (rows.length === 0) throw new ServerNotFound()
  request.server.rcon.remove(serverId)
  try {
    await deleteSeries(
      request.server.redis,
      serverId,
      retentionOf(request.server.config)
    )
  } catch (err) {
    request.log.error({ err, serverId }, 'could not delete metric series')
  }
  return reply.code(204).send()
}
