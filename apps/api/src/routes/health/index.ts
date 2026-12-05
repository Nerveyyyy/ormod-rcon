import type { FastifyPluginAsyncZod } from '@fastify/type-provider-zod'
import { Health } from './schemas.js'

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
      schema: { tags: ['system'], response: { 200: Health } },
    },
    async () => {
      return { status: 'ok' as const, uptime: process.uptime() }
    }
  )
}

export default health
