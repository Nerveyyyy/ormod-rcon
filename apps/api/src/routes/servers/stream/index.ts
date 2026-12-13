import type { FastifyPluginAsyncZod } from '@fastify/type-provider-zod'
import { streamStatuses } from './service.js'

const stream: FastifyPluginAsyncZod = async (fastify) => {
  fastify.get(
    '',
    {
      sse: 'only',
      config: { permissions: { community: ['read'] } },
      schema: {
        tags: ['servers'],
        summary: 'Stream connection status changes for every server',
      },
    },
    streamStatuses
  )
}

export default stream
