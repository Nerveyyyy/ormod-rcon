import type { DbClient } from '@ormod/database'
import { and, eq, server } from '@ormod/database'
import { ServerNotFound } from './errors.js'

export const ownServer = (organizationId: string, serverId: string) => {
  return and(eq(server.id, serverId), eq(server.organizationId, organizationId))
}

export const assertServer = async (
  db: DbClient,
  organizationId: string,
  serverId: string
): Promise<void> => {
  const [row] = await db
    .select({ id: server.id })
    .from(server)
    .where(ownServer(organizationId, serverId))
  if (!row) throw new ServerNotFound()
}
