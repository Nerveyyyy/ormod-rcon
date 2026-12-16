import type { DbClient } from '@ormod/database'
import { and, eq, inArray, server } from '@ormod/database'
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

export const orgServers = (db: DbClient, organizationId: string) => {
  return db
    .select({ id: server.id })
    .from(server)
    .where(eq(server.organizationId, organizationId))
}

export const orgServerIds = async (
  db: DbClient,
  organizationId: string
): Promise<string[]> => {
  const rows = await orgServers(db, organizationId)
  return rows.map((row) => {
    return row.id
  })
}

export const assertServers = async (
  db: DbClient,
  organizationId: string,
  serverIds: string[]
): Promise<void> => {
  if (serverIds.length === 0) return
  const rows = await db
    .select({ id: server.id })
    .from(server)
    .where(
      and(
        eq(server.organizationId, organizationId),
        inArray(server.id, serverIds)
      )
    )
  if (rows.length !== new Set(serverIds).size) throw new ServerNotFound()
}
