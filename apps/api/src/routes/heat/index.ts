import type { FastifyPluginAsyncZod } from '@fastify/type-provider-zod'
import { getHeatSchema } from './schemas.js'
import { getHeat } from './service.js'

const heat: FastifyPluginAsyncZod = async (fastify) => {
  // no operationId: thousands of numbers, of no use to an MCP client
  fastify.get(
    '',
    {
      config: { permissions: { server: ['read'] } },
      schema: {
        tags: ['heat'],
        summary: 'Count deaths, visitors or time per square of the map',
        ...getHeatSchema,
      },
    },
    getHeat
  )
}

export default heat
