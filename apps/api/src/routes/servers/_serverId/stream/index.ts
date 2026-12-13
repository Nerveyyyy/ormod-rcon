import type { FastifyPluginAsyncZod } from '@fastify/type-provider-zod'
import { streamServerSchema } from './schemas.js'
import { streamServer } from './service.js'

const stream: FastifyPluginAsyncZod = async (fastify) => {
  fastify.get(
    '',
    {
      sse: 'only',
      config: { permissions: { server: ['read'] } },
      schema: {
        tags: ['servers'],
        summary: 'Stream live changes for one server',
        ...streamServerSchema,
      },
    },
    streamServer
  )
}

export default stream
