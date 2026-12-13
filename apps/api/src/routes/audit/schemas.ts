import { z } from 'zod'
import { listQuery, Page, PgText } from '../../lib/schemas.js'
import { ServerParams } from '../servers/schemas.js'

export const ListAuditLogQuery = listQuery({
  sort: ['createdAt'],
  defaultSort: 'createdAt',
  defaultOrder: 'desc',
  filters: {
    serverId: ServerParams.shape.serverId.optional(),
    actorId: PgText.max(255).optional(),
    action: PgText.max(100).optional(),
  },
}).omit({ q: true })

export const AuditEntry = z.object({
  id: z.string(),
  organizationId: z.string(),
  actorType: z.enum(['user', 'schedule', 'mcp', 'system']),
  actorId: z.string().nullable(),
  actorLabel: z.string(),
  channel: z.enum(['web', 'mcp']).nullable(),
  serverId: z.string().nullable(),
  action: z.string(),
  target: z.string().nullable(),
  targetLabel: z.string().nullable(),
  details: z.unknown(),
  ip: z.string().nullable(),
  userAgent: z.string().nullable(),
  createdAt: z.iso.datetime(),
})

export const AuditPage = Page(AuditEntry)

export const listAuditLogSchema = {
  querystring: ListAuditLogQuery,
  response: { 200: AuditPage },
}
