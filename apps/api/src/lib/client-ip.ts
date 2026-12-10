import { isIP } from 'node:net'
import proxyAddr from '@fastify/proxy-addr'
import type { FastifyRequest } from 'fastify'

// Rewrites X-Forwarded-For to the one client address, so request.ip (read
// from the raw headers on every access), the rate limiter and better-auth,
// which trusts X-Forwarded-For as sent, all agree.
export const clientIpHook = (trustedProxies: string[], header?: string) => {
  const isTrusted = proxyAddr.compile(trustedProxies)
  const isPrivate = proxyAddr.compile('uniquelocal')
  const name = header?.trim().toLowerCase()
  let warned = false

  return async (request: FastifyRequest): Promise<void> => {
    const { raw } = request
    const from = raw.socket.remoteAddress
    const value = name ? raw.headers[name] : undefined
    // a CDN header is only as honest as the peer that sent it
    const ip =
      typeof value === 'string' && isIP(value) && from && isTrusted(from, 0)
        ? value
        : request.ip
    if (
      !warned &&
      raw.headers['x-forwarded-for'] &&
      from &&
      isPrivate(from, 0) &&
      !isTrusted(from, 0)
    ) {
      warned = true
      request.log.warn(
        `X-Forwarded-For arrived from ${from}, which is not a trusted proxy, so the client address is ${from}. Set TRUSTED_PROXIES if a reverse proxy runs there.`
      )
    }
    raw.headers['x-forwarded-for'] = ip
  }
}
