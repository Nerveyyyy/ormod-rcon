import rateLimit from '@fastify/rate-limit'
import type { FastifyInstance, FastifyRequest } from 'fastify'
import { mcpCaller } from '#lib/mcp-caller.js'

// rate-limit's onRoute hook runs before a plugin's own, so a route that opts
// out with config.rateLimit false is skipped here at request time
export const skipsLimit = (request: FastifyRequest): boolean => {
  return request.routeOptions.config.rateLimit === (false as unknown)
}

export const autoConfig = (fastify: FastifyInstance) => {
  return {
    redis: fastify.redis,
    nameSpace: 'ormod-rl:',
    skipOnError: true,
    allowList: skipsLimit,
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

export default rateLimit
