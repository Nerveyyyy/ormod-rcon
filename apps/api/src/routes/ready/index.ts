import type { FastifyPluginAsyncZod } from '@fastify/type-provider-zod'
import { getReadySchema } from './schemas.js'
import { getReady } from './service.js'

const ready: FastifyPluginAsyncZod = async (fastify) => {
  fastify.get(
    '',
    {
      config: { public: true },
      schema: { hide: true, ...getReadySchema },
    },
    getReady
  )
}

export default ready
