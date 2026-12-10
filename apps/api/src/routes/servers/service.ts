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
import type { FastifyInstance } from 'fastify'
import { ServerExists, ServerNotFound } from '../../lib/errors.js'
import { paginate } from '../../lib/paginate.js'
import type {
  CreateServerBody,
  ListServersQuery,
  Server,
  ServerPage,
  UpdateServerBody,
} from './schemas.js'

const columns = {
  id: server.id,
  name: server.name,
  host: server.host,
  port: server.port,
  secure: server.secure,
  createdAt: server.createdAt,
  updatedAt: server.updatedAt,
}

type Row = Omit<typeof server.$inferSelect, 'organizationId' | 'password'>

const toServer = (row: Row): Server => {
  return {
    ...row,
    createdAt: row.createdAt.toISOString(),
    updatedAt: row.updatedAt.toISOString(),
  }
}

const escapeLike = (value: string): string => {
  return value.replaceAll(/[\\%_]/g, '\\$&')
}

export const listServers = async (
  fastify: FastifyInstance,
  organizationId: string,
  query: ListServersQuery
): Promise<ServerPage> => {
  const filters: (SQL | undefined)[] = [
    eq(server.organizationId, organizationId),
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
      return fastify.db
        .select(columns)
        .from(server)
        .where(where)
        .orderBy(...orderBy)
        .limit(limit)
    }
  )
  return { items: items.map(toServer), nextCursor }
}

export const getServer = async (
  fastify: FastifyInstance,
  organizationId: string,
  serverId: string
): Promise<Server> => {
  const [row] = await fastify.db
    .select(columns)
    .from(server)
    .where(
      and(eq(server.id, serverId), eq(server.organizationId, organizationId))
    )
  if (!row) throw new ServerNotFound()
  return toServer(row)
}

export const createServer = async (
  fastify: FastifyInstance,
  organizationId: string,
  { password, ...body }: CreateServerBody
): Promise<Server> => {
  const id = randomUUIDv7()
  try {
    const [row] = await fastify.db
      .insert(server)
      .values({
        ...body,
        id,
        organizationId,
        password: fastify.encrypter.encrypt(password, id),
      })
      .returning(columns)
    return toServer(row!)
  } catch (error) {
    if (isUniqueViolation(error)) throw new ServerExists()
    throw error
  }
}

export const updateServer = async (
  fastify: FastifyInstance,
  organizationId: string,
  serverId: string,
  { password, ...body }: UpdateServerBody
): Promise<Server> => {
  const values = {
    ...body,
    ...(password === undefined
      ? {}
      : { password: fastify.encrypter.encrypt(password, serverId) }),
  }
  if (Object.keys(values).length === 0) {
    return getServer(fastify, organizationId, serverId)
  }
  try {
    const [row] = await fastify.db
      .update(server)
      .set(values)
      .where(
        and(eq(server.id, serverId), eq(server.organizationId, organizationId))
      )
      .returning(columns)
    if (!row) throw new ServerNotFound()
    return toServer(row)
  } catch (error) {
    if (isUniqueViolation(error)) throw new ServerExists()
    throw error
  }
}

export const deleteServer = async (
  fastify: FastifyInstance,
  organizationId: string,
  serverId: string
): Promise<void> => {
  const rows = await fastify.db
    .delete(server)
    .where(
      and(eq(server.id, serverId), eq(server.organizationId, organizationId))
    )
    .returning({ id: server.id })
  if (rows.length === 0) throw new ServerNotFound()
}
