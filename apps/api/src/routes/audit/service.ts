import { and, auditLog, eq } from '@ormod/database'
import { paginate } from '../../lib/paginate.js'
import type { Handler } from '../../lib/server.js'
import { toWire } from '../../lib/wire.js'
import type { listAuditLogSchema } from './schemas.js'

export const listAuditLog: Handler<typeof listAuditLogSchema> = async (
  request
) => {
  const { db } = request.server
  const query = request.query
  const { items, nextCursor } = await paginate(
    query,
    {
      sortColumns: { createdAt: auditLog.createdAt },
      idColumn: auditLog.id,
      where: and(
        eq(auditLog.organizationId, request.member.organizationId),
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
