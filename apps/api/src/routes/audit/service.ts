import { can, serversWhere } from '@ormod/auth'
import { and, auditLog, eq, inArray, isNotNull } from '@ormod/database'
import { paginate } from '../../lib/paginate.js'
import type { Handler } from '../../lib/server.js'
import { toWire } from '../../lib/wire.js'
import type { listAuditLogSchema } from './schemas.js'

export const listAuditLog: Handler<typeof listAuditLogSchema> = async (
  request
) => {
  const { db } = request.server
  const query = request.query
  const { organizationId, role, grants } = request.member
  const readable = serversWhere(grants, { server: ['read'] })
  // a member's rows without a server stay hidden
  const scope = can(role, { server: ['update'] })
    ? undefined
    : readable
      ? inArray(auditLog.serverId, readable)
      : isNotNull(auditLog.serverId)
  const { items, nextCursor } = await paginate(
    query,
    {
      sortColumns: { createdAt: auditLog.createdAt },
      idColumn: auditLog.id,
      where: and(
        eq(auditLog.organizationId, organizationId),
        scope,
        query.serverId ? eq(auditLog.serverId, query.serverId) : undefined,
        query.actorId ? eq(auditLog.actorId, query.actorId) : undefined,
        query.action ? eq(auditLog.action, query.action) : undefined
      ),
    },
    ({ where, orderBy, limit }) => {
      return db
        .select()
        .from(auditLog)
        .where(where)
        .orderBy(...orderBy)
        .limit(limit)
    }
  )
  return { items: items.map(toWire), nextCursor }
}
