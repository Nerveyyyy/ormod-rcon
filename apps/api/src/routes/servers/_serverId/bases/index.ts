import type { FastifyPluginAsyncZod } from '@fastify/type-provider-zod'
import { listServerBasesSchema } from './schemas.js'
import { listServerBases } from './service.js'

const bases: FastifyPluginAsyncZod = async (fastify) => {
  fastify.get(
    '',
    {
      config: { permissions: { server: ['read'] } },
      schema: {
        operationId: 'listServerBases',
        tags: ['servers'],
        summary: 'List the bases with authorized players on one server',
        ...listServerBasesSchema,
      },
    },
    listServerBases
  )
}

export default bases
