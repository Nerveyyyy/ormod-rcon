import type { Auth, CreateAuthOptions } from '@ormod/auth'
import { createAuth } from '@ormod/auth'
import type { FastifyBaseLogger } from 'fastify'
import fp from 'fastify-plugin'
import { withoutParams } from '../../lib/logger.js'
import { mcpResource } from '../../lib/mcp-caller.js'

type AuthLogger = NonNullable<CreateAuthOptions['logger']>

declare module 'fastify' {
  interface FastifyInstance {
    auth: Auth
  }
}

// pino's err serializer cleans errors, so they go out as `err`
export const authLogger = (log: FastifyBaseLogger): AuthLogger => {
  return {
    disableColors: true,
    log: (level, message, ...args) => {
      const err = args.find((arg) => {
        return arg instanceof Error
      })
      const rest = args.filter((arg) => {
        return arg !== err
      })
      // better-auth logs some query errors as a bare message string
      log[level](
        { err, args: rest.length > 0 ? rest : undefined },
        withoutParams(message, false) as string
      )
    },
  }
}

export default fp(
  async (fastify) => {
    const {
      MCP_ENABLED,
      PUBLIC_URL,
      TURNSTILE_SITE_KEY,
      TURNSTILE_SECRET_KEY,
    } = fastify.config
    const auth = createAuth({
      logger: authLogger(fastify.log),
      db: fastify.db,
      secret: fastify.config.BETTER_AUTH_SECRET,
      baseURL: PUBLIC_URL,
      trustedOrigins: [PUBLIC_URL],
      redisClient: fastify.redis,
      mcpResource: MCP_ENABLED ? mcpResource(PUBLIC_URL) : undefined,
      turnstileSecretKey: TURNSTILE_SITE_KEY ? TURNSTILE_SECRET_KEY : undefined,
      secure: fastify.config.NODE_ENV !== 'development',
    })
    fastify.decorate('auth', auth)
  },
  { name: 'auth', dependencies: ['@fastify/env', 'database', 'redis'] }
)
