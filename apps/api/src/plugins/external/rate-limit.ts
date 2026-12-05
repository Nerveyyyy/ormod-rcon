import rateLimit from '@fastify/rate-limit'
import fp from 'fastify-plugin'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import { mcpCaller } from '../../lib/mcp-caller.js'

export const rateLimitOptions = () => {
  return {
    nameSpace: 'ormod-rl:',
    skipOnError: true,
    max: 600,
    timeWindow: '1 minute',
    keyGenerator: (request: FastifyRequest) => {
      // MCP tool calls are injected, so they all come from 127.0.0.1
      const caller = mcpCaller.getStore()
      if (caller) {
        return `mcp:${caller.user.id}`
      }
      return request.ip
    },
  }
}

export default fp(
  async (fastify: FastifyInstance) => {
    await fastify.register(rateLimit, {
      redis: fastify.redis,
      ...rateLimitOptions(),
    })
  },
  { name: 'rate-limit', dependencies: ['redis'] }
)
