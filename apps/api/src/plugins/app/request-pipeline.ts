import type { Permissions, Session } from '@ormod/auth'
import { can, findMembership, fromNodeHeaders } from '@ormod/auth'
import type { FastifyRequest } from 'fastify'
import fp from 'fastify-plugin'
import {
  NotSignedIn,
  OriginNotAllowed,
  PasswordChangeRequired,
  PermissionDenied,
} from '../../lib/errors.js'
import { mcpCaller } from '../../lib/mcp-caller.js'

// Runs after the client ip and request id (app.ts), rate limit,
// under-pressure and request-context hooks. errorHandler and
// RequestLogController run after it.

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

interface Member {
  userId: string
  organizationId: string
  role: string
}

declare module 'fastify' {
  interface FastifyContextConfig {
    public?: true
    permissions?: Permissions
    allowPasswordChange?: true
  }
  interface FastifyRequest {
    user: Session['user'] | null
    organizationId: string | null
    role: string | null
    // the signed-in member, for routes with permissions; throws anywhere else
    member: Member
  }
}

export default fp(
  async (fastify) => {
    const { auth } = fastify

    fastify.decorateRequest('user', null)
    fastify.decorateRequest('organizationId', null)
    fastify.decorateRequest('role', null)
    fastify.decorateRequest('member', {
      getter(this: FastifyRequest): Member {
        const { user, organizationId, role } = this
        if (!user || !organizationId || !role) {
          throw new Error('this route has no signed-in member')
        }
        return { userId: user.id, organizationId, role }
      },
    })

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
        throw new NotSignedIn()
      }
      const { user, session } = caller
      if (!config.allowPasswordChange && user.mustChangePassword) {
        throw new PasswordChangeRequired()
      }

      // looked up per request, so a role change applies at once
      const membership = session.activeOrganizationId
        ? await findMembership(
            fastify.db,
            user.id,
            session.activeOrganizationId
          )
        : null
      const { permissions } = config
      if (permissions && !(membership && can(membership.role, permissions))) {
        throw new PermissionDenied()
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
  },
  {
    name: 'request-pipeline',
    dependencies: [
      '@fastify/env',
      '@fastify/request-context',
      'auth',
      'database',
    ],
  }
)
