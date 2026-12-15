import type { Permissions, ServerGrant, Session } from '@ormod/auth'
import {
  can,
  canOnServer,
  findGrants,
  findMembership,
  fromNodeHeaders,
  isViewOnly,
} from '@ormod/auth'
import type { FastifyRequest } from 'fastify'
import fp from 'fastify-plugin'
import {
  NotSignedIn,
  OriginNotAllowed,
  PasswordChangeRequired,
  PermissionDenied,
  SecondFactorRequired,
} from '#lib/errors.js'
import { mcpCaller } from '#lib/mcp-caller.js'

// Runs after the client ip and request id (app.ts), rate limit,
// under-pressure and request-context hooks. errorHandler and
// RequestLogController run after it.

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

interface Member {
  userId: string
  organizationId: string
  role: string
  // owners and admins hold one, manager on every server
  grants: ServerGrant[]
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
    grants: ServerGrant[] | null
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
    fastify.decorateRequest('grants', null)
    fastify.decorateRequest('member', {
      getter(this: FastifyRequest): Member {
        const { user, organizationId, role, grants } = this
        if (!user || !organizationId || !role || !grants) {
          throw new Error('this route has no signed-in member')
        }
        return { userId: user.id, organizationId, role, grants }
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
      const grants =
        permissions && membership
          ? await findGrants(fastify.db, user.id, membership)
          : null
      if (permissions) {
        // A member's server roles judge a route on one server by the role
        // there, and any other route by the role on any server. Services
        // narrow lists and cross-server actions to the servers allowed.
        const { serverId } = request.params as { serverId?: string }
        const allowed =
          membership &&
          (can(membership.role, permissions) ||
            canOnServer(grants ?? [], permissions, serverId))
        if (!allowed) {
          throw new PermissionDenied()
        }
      }

      if (
        membership &&
        !SAFE_METHODS.has(request.method) &&
        (await isViewOnly(fastify.db, user.id, membership.organizationId))
      ) {
        throw new SecondFactorRequired()
      }

      const organizationId = membership?.organizationId ?? null
      const role = membership?.role ?? null
      request.grants = grants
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
