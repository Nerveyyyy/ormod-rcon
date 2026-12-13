import { randomUUIDv7 } from 'node:crypto'
import type { IncomingMessage } from 'node:http'
import { STATUS_CODES } from 'node:http'
import { isIP } from 'node:net'
import proxyAddr from '@fastify/proxy-addr'
import type { ZodTypeProvider } from '@fastify/type-provider-zod'
import type {
  ContextConfigDefault,
  FastifyError,
  FastifyReply,
  FastifyRequest,
  FastifySchema,
  RawReplyDefaultExpression,
  RawRequestDefaultExpression,
  RawServerDefault,
  RouteGenericInterface,
  RouteHandlerMethod,
} from 'fastify'
import { RconError } from 'ormod-rcon'
import { GameCommandFailed, PlayerNotOnline } from './errors.js'
import { logUrl } from './logger.js'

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
        { from },
        'x-forwarded-for came from an untrusted proxy, set TRUSTED_PROXIES if a reverse proxy runs there'
      )
    }
    raw.headers['x-forwarded-for'] = ip
  }
}

const SAFE_REQUEST_ID = /^[\w.:-]{1,128}$/

export const requestIdGenerator = (trustedProxies: string[]) => {
  const isTrusted = proxyAddr.compile(trustedProxies)

  return (req: IncomingMessage): string => {
    const incoming = req.headers['x-request-id']
    const from = req.socket.remoteAddress
    if (
      typeof incoming === 'string' &&
      SAFE_REQUEST_ID.test(incoming) &&
      from &&
      isTrusted(from, 0)
    ) {
      return incoming
    }
    return randomUUIDv7()
  }
}

export const DEFAULT_TRUSTED_PROXIES = ['127.0.0.0/8', '::1/128']

export const parseTrustedProxies = (raw?: string): string[] => {
  const list = (raw ?? '')
    .split(',')
    .map((entry) => {
      return entry.trim()
    })
    .filter(Boolean)
  return list.length > 0 ? list : DEFAULT_TRUSTED_PROXIES
}

const PLAYER_CODES = new Set(['PLAYER_NOT_ONLINE', 'PLAYER_NOT_FOUND'])

const fromGame = (err: RconError): FastifyError => {
  return PLAYER_CODES.has(err.code)
    ? new PlayerNotOnline()
    : new GameCommandFailed()
}

export const errorHandler = (
  thrown: FastifyError,
  request: FastifyRequest,
  reply: FastifyReply
): FastifyReply => {
  const err = thrown instanceof RconError ? fromGame(thrown) : thrown
  const statusCode =
    err.statusCode && err.statusCode >= 400 ? err.statusCode : 500
  const context = {
    err,
    request: {
      method: request.method,
      url: logUrl(request.url),
      params: request.params,
    },
  }
  if (thrown instanceof RconError) {
    request.log.warn(
      { gameCode: thrown.code, request: context.request },
      thrown.message
    )
  } else if (err.code === 'FST_UNDER_PRESSURE') {
    request.log.warn({ request: context.request }, err.message)
  } else if (statusCode >= 500) {
    request.log.error(context, 'unhandled error')
  }

  // a 502 is a failed game command and a 503 is shed load or an unavailable
  // dependency, so their messages help the caller
  const exposed = statusCode < 500 || statusCode === 502 || statusCode === 503
  return reply.code(statusCode).send({
    statusCode,
    code: exposed ? err.code : undefined,
    error: STATUS_CODES[statusCode],
    message: exposed ? err.message : 'Internal Server Error',
  })
}

// a route handler typed from its route schema object
export type Handler<Schema extends FastifySchema = FastifySchema> =
  RouteHandlerMethod<
    RawServerDefault,
    RawRequestDefaultExpression,
    RawReplyDefaultExpression,
    RouteGenericInterface,
    ContextConfigDefault,
    Schema,
    ZodTypeProvider
  >
