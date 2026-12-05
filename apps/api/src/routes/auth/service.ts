import { posix } from 'node:path'
import type { FastifyReply, FastifyRequest } from 'fastify'
import { PasswordChangeRequired } from '../../lib/errors.js'
import { toWebRequest } from '../../lib/web-request.js'
import { fromNodeHeaders } from '@ormod/auth'

const PASSWORD_CHANGE_EXEMPT = new Set([
  '/api/auth/get-session',
  '/api/auth/sign-out',
  '/api/auth/change-password',
  // a forced account gets sent to change its password, never a code
  '/api/auth/oauth2/authorize',
])

// Routing decodes the path before matching, so classify the decoded and
// normalised form or an encoded path could dodge the check.
const isPasswordChangeExempt = (pathname: string): boolean => {
  let path = pathname
  try {
    path = decodeURIComponent(path)
  } catch {
    // malformed escapes never reach a route, so the raw path is fine here
  }
  path = posix.normalize(path).toLowerCase()
  return (
    PASSWORD_CHANGE_EXEMPT.has(path) ||
    path.startsWith('/api/auth/sign-in/') ||
    path.startsWith('/api/auth/two-factor/verify-')
  )
}

export const proxyAuth = async (
  request: FastifyRequest,
  reply: FastifyReply
): Promise<FastifyReply> => {
  const { auth } = request.server
  const publicUrl = request.server.config.PUBLIC_URL
  // check the normalised path better-auth will route on, not the raw url
  const url = new URL(request.url, publicUrl)
  if (!isPasswordChangeExempt(url.pathname)) {
    const session = await auth.api.getSession({
      headers: fromNodeHeaders(request.headers),
    })
    if (session?.user.mustChangePassword) {
      throw new PasswordChangeRequired()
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
