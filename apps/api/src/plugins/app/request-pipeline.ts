import {
  type Auth,
  can,
  findMembership,
  fromNodeHeaders,
  type Permissions,
} from '@ormod/auth'
import type { FastifyPluginAsync } from 'fastify'
import fp from 'fastify-plugin'
import { mcpCaller } from '../../lib/mcp-caller.js'
import { OriginNotAllowed, PasswordChangeRequired } from '../../lib/errors.js'

// Runs after the client ip and request id (app.ts), rate limit,
// under-pressure and request-context hooks. errorHandler and
// RequestLogController run after it.

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

declare module 'fastify' {
  interface FastifyContextConfig {
    public?: true
    permissions?: Permissions
    allowPasswordChange?: true
  }
  interface FastifyRequest {
    user: Auth['$Infer']['Session']['user'] | null
    organizationId: string | null
    role: string | null
  }
}

const requestPipeline: FastifyPluginAsync = async (fastify) => {
  const { auth } = fastify

  fastify.decorateRequest('user', null)
  fastify.decorateRequest('organizationId', null)
  fastify.decorateRequest('role', null)

  // better-auth checks Origin on its own routes only. A browser sends the
  // cookie on any same-site request, so every other write needs the check too
  const dashboardOrigin = new URL(fastify.config.PUBLIC_URL).origin
  fastify.addHook('onRequest', async (request) => {
    if (SAFE_METHODS.has(request.method) || !request.headers.cookie) {
      return
    }
    const { origin } = request.headers
    const allowed = origin
      ? origin === dashboardOrigin
      : request.headers['sec-fetch-site'] === 'same-origin'
    if (!allowed) {
      throw new OriginNotAllowed()
    }
  })

  // preParsing, so the route-level rate limit (onRequest) runs before this gate
  fastify.addHook('preParsing', async (request) => {
    if (request.is404) {
      return
    }
    const { config } = request.routeOptions
    if (config.public) {
      return
    }

    const caller =
      mcpCaller.getStore() ??
      (await auth.api.getSession({
        headers: fromNodeHeaders(request.headers),
      }))
    if (!caller) {
      throw fastify.httpErrors.unauthorized('not signed in')
    }
    const { user, session } = caller
    if (!config.allowPasswordChange && user.mustChangePassword) {
      throw new PasswordChangeRequired()
    }

    // looked up per request, so a role change applies at once
    const membership = session.activeOrganizationId
      ? await findMembership(fastify.db, user.id, session.activeOrganizationId)
      : null
    const { permissions } = config
    if (permissions && !(membership && can(membership.role, permissions))) {
      throw fastify.httpErrors.forbidden('your role does not allow this')
    }

    const organizationId = membership?.organizationId ?? null
    const role = membership?.role ?? null
    request.user = user
    request.organizationId = organizationId
    request.role = role
    request.requestContext.set('user', user)
    request.requestContext.set('organizationId', organizationId)
    request.requestContext.set('role', role)
  })
}

export default fp(requestPipeline, {
  name: 'request-pipeline',
  dependencies: ['auth'],
})
