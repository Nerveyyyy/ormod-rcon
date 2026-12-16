import type { FastifyPluginAsyncZod } from '@fastify/type-provider-zod'
import { getServerMovementSchema } from './schemas.js'
import { getServerMovement } from './service.js'

const movement: FastifyPluginAsyncZod = async (fastify) => {
  fastify.get(
    '',
    {
      config: { permissions: { server: ['read'] } },
      schema: {
        operationId: 'getServerMovement',
        tags: ['servers'],
        summary: 'Get where players were on one server over a span',
        ...getServerMovementSchema,
      },
    },
    getServerMovement
  )
}

export default movement
