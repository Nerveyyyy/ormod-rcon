import { randomUUIDv7 } from 'node:crypto'
import type { IncomingMessage } from 'node:http'
import proxyAddr from '@fastify/proxy-addr'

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
