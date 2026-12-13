import type { FastifyPluginAsync } from 'fastify'
import { streamStatuses } from './service.js'

const stream: FastifyPluginAsync = async (fastify) => {
  fastify.get(
    '',
    {
      sse: 'only',
      config: { permissions: { server: ['read'] } },
      schema: {
        tags: ['servers'],
        summary: 'Stream connection status changes for every server',
      },
    },
    streamStatuses
  )
}

export default stream
