import type { FastifyPluginAsyncZod } from '@fastify/type-provider-zod'
import { listPlayerBasesSchema } from './schemas.js'
import { listPlayerBases } from './service.js'

const bases: FastifyPluginAsyncZod = async (fastify) => {
  fastify.get(
    '',
    {
      config: { permissions: { player: ['read'] } },
      schema: {
        operationId: 'listPlayerBases',
        tags: ['players'],
        summary: 'List the bases a player was ever authorized on',
        ...listPlayerBasesSchema,
      },
    },
    listPlayerBases
  )
}

export default bases
