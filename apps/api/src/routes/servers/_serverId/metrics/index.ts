import type { FastifyPluginAsyncZod } from '@fastify/type-provider-zod'
import { ServerParams } from '../../schemas.js'
import { MetricsQuery, MetricsResponse } from './schemas.js'
import { getMetrics } from './service.js'

const metrics: FastifyPluginAsyncZod = async (fastify) => {
  fastify.get(
    '',
    {
      config: { permissions: { server: ['read'] } },
      schema: {
        operationId: 'getServerMetrics',
        tags: ['servers'],
        summary: 'Get a metric series for one server',
        params: ServerParams,
        querystring: MetricsQuery,
        response: { 200: MetricsResponse },
      },
    },
    getMetrics
  )
}

export default metrics
