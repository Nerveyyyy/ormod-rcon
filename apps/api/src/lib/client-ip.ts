import { isIP } from 'node:net'
import proxyAddr from '@fastify/proxy-addr'
import type { FastifyRequest } from 'fastify'

// Rewrites X-Forwarded-For to the one client address, so request.ip (read
// from the raw headers on every access), the rate limiter and better-auth,
// which trusts X-Forwarded-For as sent, all agree.
export const clientIpHook = (trustedProxies: string[], header?: string) => {
  const isTrusted = proxyAddr.compile(trustedProxies)
  const name = header?.trim().toLowerCase()

  return async (request: FastifyRequest): Promise<void> => {
    const { raw } = request
    const from = raw.socket.remoteAddress
    const value = name ? raw.headers[name] : undefined
    // a CDN header is only as honest as the peer that sent it
    const ip =
      typeof value === 'string' && isIP(value) && from && isTrusted(from, 0)
        ? value
        : request.ip
    raw.headers['x-forwarded-for'] = ip
  }
}
