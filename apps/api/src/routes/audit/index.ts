import type { FastifyPluginAsyncZod } from '@fastify/type-provider-zod'
import { listAuditLogSchema } from './schemas.js'
import { listAuditLog } from './service.js'

const audit: FastifyPluginAsyncZod = async (fastify) => {
  fastify.get(
    '',
    {
      config: { permissions: { server: ['read'] } },
      schema: {
        operationId: 'listAuditLog',
        tags: ['audit'],
        summary: 'List what panel users and schedules did',
        ...listAuditLogSchema,
      },
    },
    listAuditLog
  )
}

export default audit
