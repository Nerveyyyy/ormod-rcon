import { and, eq, server } from '@ormod/database'
import type { FastifyInstance } from 'fastify'
import { ServerNotFound } from './errors.js'

export const assertServer = async (
  fastify: FastifyInstance,
  organizationId: string,
  serverId: string
): Promise<void> => {
  const [row] = await fastify.db
    .select({ id: server.id })
    .from(server)
    .where(
      and(eq(server.id, serverId), eq(server.organizationId, organizationId))
    )
  if (!row) throw new ServerNotFound()
}
