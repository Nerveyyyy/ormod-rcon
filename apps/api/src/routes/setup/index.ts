import type { FastifyPluginAsyncZod } from '@fastify/type-provider-zod'
import { completeSetupSchema } from './schemas.js'
import { completeSetup } from './service.js'

const setup: FastifyPluginAsyncZod = async (fastify) => {
  fastify.post(
    '',
    {
      config: {
        public: true,
        rateLimit: { max: 5, timeWindow: '1 minute' },
      },
      schema: { hide: true, ...completeSetupSchema },
    },
    completeSetup
  )
}

export default setup
