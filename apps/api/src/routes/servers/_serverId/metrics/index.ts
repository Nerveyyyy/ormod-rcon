import type { FastifyPluginAsyncZod } from '@fastify/type-provider-zod'
import { getServerMetricsSchema } from './schemas.js'
import { getServerMetrics } from './service.js'

const metrics: FastifyPluginAsyncZod = async (fastify) => {
  fastify.get(
    '',
    {
      config: { permissions: { server: ['read'] } },
      schema: {
        operationId: 'getServerMetrics',
        tags: ['servers'],
        summary: 'Get a metric series for one server',
        ...getServerMetricsSchema,
      },
    },
    getServerMetrics
  )
}

export default metrics
