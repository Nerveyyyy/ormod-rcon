import type { FastifyPluginAsyncZod } from '@fastify/type-provider-zod'
import { listPlayerHitsSchema } from './schemas.js'
import { listPlayerHits } from './service.js'

const hits: FastifyPluginAsyncZod = async (fastify) => {
  fastify.get(
    '',
    {
      config: { permissions: { player: ['read'] } },
      schema: {
        operationId: 'listPlayerHits',
        tags: ['players'],
        summary: 'List the hits a player dealt or took',
        ...listPlayerHitsSchema,
      },
    },
    listPlayerHits
  )
}

export default hits
