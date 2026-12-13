import type { FastifyPluginAsyncZod } from '@fastify/type-provider-zod'
import { getHealthSchema } from './schemas.js'
import { getHealth } from './service.js'

const health: FastifyPluginAsyncZod = async (fastify) => {
  fastify.get(
    '',
    {
      config: {
        public: true,
        // liveness stays up under load so the container is not restarted
        pressureHandler: () => {
          return undefined
        },
      },
      schema: { tags: ['system'], ...getHealthSchema },
    },
    getHealth
  )
}

export default health
