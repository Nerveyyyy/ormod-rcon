import { posix } from 'node:path'
import { findMembership, fromNodeHeaders, isViewOnly } from '@ormod/auth'
import { PasswordChangeRequired, SecondFactorRequired } from '#lib/errors.js'
import type { Handler } from '#lib/server.js'
import { toWebRequest } from '#lib/web-request.js'

const PASSWORD_CHANGE_EXEMPT = new Set([
  '/api/auth/get-session',
  '/api/auth/sign-out',
  '/api/auth/change-password',
  // a forced account gets sent to change its password, never a code
  '/api/auth/oauth2/authorize',
])

// What a view-only member may still call besides the paths above: adding a
// second factor and reading. Anything else is refused, so a new endpoint
// starts out blocked.
const VIEW_ONLY_ALLOWED = new Set([
  '/api/auth/two-factor/enable',
  '/api/auth/passkey/generate-register-options',
  '/api/auth/passkey/verify-registration',
  '/api/auth/passkey/list-user-passkeys',
  '/api/auth/passkey/delete-passkey',
  '/api/auth/passkey/generate-authenticate-options',
  '/api/auth/passkey/verify-authentication',
  '/api/auth/organization/get-active-member-role',
  '/api/auth/organization/list-members',
  '/api/auth/organization/list-invitations',
  '/api/auth/oauth2/public-client',
])

// Routing decodes the path before matching, so classify the decoded and
// normalised form or an encoded path could dodge the check.
const routedPath = (pathname: string): string => {
  let path = pathname
  try {
    path = decodeURIComponent(path)
  } catch {
    // malformed escapes never reach a route, so the raw path is fine here
  }
  return posix.normalize(path).toLowerCase()
}

const isPasswordChangeExempt = (path: string): boolean => {
  return (
    PASSWORD_CHANGE_EXEMPT.has(path) ||
    path.startsWith('/api/auth/sign-in/') ||
    path.startsWith('/api/auth/two-factor/verify-')
  )
}

export const proxyAuth: Handler = async (request, reply) => {
  const { auth } = request.server
  const publicUrl = request.server.config.PUBLIC_URL
  // check the normalised path better-auth will route on, not the raw url
  const url = new URL(request.url, publicUrl)
  const path = routedPath(url.pathname)
  if (!isPasswordChangeExempt(path)) {
    const session = await auth.api.getSession({
      headers: fromNodeHeaders(request.headers),
    })
    if (session?.user.mustChangePassword) {
      throw new PasswordChangeRequired()
    }
    if (session && !VIEW_ONLY_ALLOWED.has(path)) {
      const { db } = request.server
      const membership = await findMembership(db, session.user.id)
      if (
        membership &&
        (await isViewOnly(db, session.user.id, membership.organizationId))
      ) {
        throw new SecondFactorRequired()
      }
    }
  }

  const response = await auth.handler(
    toWebRequest(request, publicUrl, request.body as BodyInit | undefined)
  )
  const text = response.body ? await response.text() : null

  const setCookies = response.headers.getSetCookie()
  response.headers.forEach((value, key) => {
    if (key !== 'set-cookie') {
      void reply.header(key, value)
    }
  })
  if (setCookies.length > 0) {
    void reply.header('set-cookie', setCookies)
  }
  reply.status(response.status)
  return reply.send(text)
}
