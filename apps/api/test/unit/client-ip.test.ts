import { Writable } from 'node:stream'
import rateLimit from '@fastify/rate-limit'
import type {
  FastifyBaseLogger,
  FastifyInstance,
  FastifyRequest,
} from 'fastify'
import Fastify from 'fastify'
import { pino } from 'pino'
import { describe, expect, it } from 'vitest'
import { RequestLogController } from '../../src/lib/logger.js'
import { clientIpHook, parseTrustedProxies } from '../../src/lib/server.js'
import { autoConfig as rateLimitConfig } from '../../src/plugins/external/rate-limit.js'

const seen = async (
  remoteAddress: string,
  headers: Record<string, string>,
  clientIpHeader?: string
) => {
  const lines: Record<string, unknown>[] = []
  const stream = new Writable({
    write(chunk, _encoding, done) {
      lines.push(JSON.parse(String(chunk)))
      done()
    },
  })
  const trustedProxies = parseTrustedProxies(undefined)
  const app = Fastify({
    trustProxy: trustedProxies,
    loggerInstance: pino({ level: 'info' }, stream) as FastifyBaseLogger,
    logController: new RequestLogController(),
  })
  app.addHook('onRequest', clientIpHook(trustedProxies, clientIpHeader))

  const keys: string[] = []
  const options = rateLimitConfig({} as FastifyInstance)
  await app.register(rateLimit, {
    ...options,
    keyGenerator: (request: FastifyRequest) => {
      const key = options.keyGenerator(request)
      keys.push(key)
      return key
    },
  })
  app.get('/ip', async (request) => {
    return {
      ip: request.ip,
      forwardedFor: request.headers['x-forwarded-for'],
    }
  })

  const res = await app.inject({ url: '/ip', remoteAddress, headers })
  await app.close()
  const logged = lines.find((line) => {
    return line.msg === 'request completed'
  })
  return { ...res.json(), key: keys[0], logged: logged?.ip }
}

const everywhere = (ip: string) => {
  return { ip, forwardedFor: ip, key: ip, logged: ip }
}

describe('clientIpHook', () => {
  describe('client ip', () => {
    it('uses the header from a trusted peer everywhere', async () => {
      const headers = {
        'cf-connecting-ip': '198.51.100.7',
        'x-forwarded-for': '203.0.113.1',
      }
      expect(await seen('127.0.0.1', headers, 'CF-Connecting-IP')).toEqual(
        everywhere('198.51.100.7')
      )
      expect(
        await seen(
          '::1',
          { 'cf-connecting-ip': '2001:db8::7' },
          'cf-connecting-ip'
        )
      ).toEqual(everywhere('2001:db8::7'))
    })

    it('ignores the header from an untrusted peer', async () => {
      const headers = {
        'cf-connecting-ip': '198.51.100.7',
        'x-forwarded-for': '203.0.113.1',
      }
      expect(await seen('8.8.8.8', headers, 'cf-connecting-ip')).toEqual(
        everywhere('8.8.8.8')
      )
    })

    it.each(['198.51.100.7, 198.51.100.8', 'not-an-ip', ''])(
      'ignores a header holding %j',
      async (value) => {
        const headers = {
          'cf-connecting-ip': value,
          'x-forwarded-for': '203.0.113.1',
        }
        expect(await seen('127.0.0.1', headers, 'cf-connecting-ip')).toEqual(
          everywhere('203.0.113.1')
        )
      }
    )

    it('ignores the header unless it is configured', async () => {
      const headers = {
        'cf-connecting-ip': '198.51.100.7',
        'x-forwarded-for': '203.0.113.1',
      }
      expect(await seen('127.0.0.1', headers)).toEqual(
        everywhere('203.0.113.1')
      )
    })

    it('collapses a forwarded chain to the address fastify resolved', async () => {
      const headers = { 'x-forwarded-for': '198.51.100.2, 198.51.100.3' }
      expect(await seen('127.0.0.1', headers)).toEqual(
        everywhere('198.51.100.3')
      )
      expect(await seen('8.8.8.8', headers)).toEqual(everywhere('8.8.8.8'))
    })
  })

  describe('untrusted private peer', () => {
    const warnings = async (
      requests: { remoteAddress: string; headers: Record<string, string> }[]
    ) => {
      const lines: Record<string, unknown>[] = []
      const stream = new Writable({
        write(chunk, _encoding, done) {
          lines.push(JSON.parse(String(chunk)))
          done()
        },
      })
      const trustedProxies = parseTrustedProxies(undefined)
      const app = Fastify({
        trustProxy: trustedProxies,
        loggerInstance: pino({ level: 'info' }, stream) as FastifyBaseLogger,
      })
      app.addHook('onRequest', clientIpHook(trustedProxies))
      app.get('/ip', async () => {
        return {}
      })
      for (const request of requests) {
        await app.inject({ url: '/ip', ...request })
      }
      await app.close()
      return lines.filter((line) => {
        return line.level === 40
      })
    }

    const forwarded = { 'x-forwarded-for': '203.0.113.1' }

    it('warns once, naming the peer and TRUSTED_PROXIES', async () => {
      const found = await warnings([
        { remoteAddress: '172.18.0.4', headers: forwarded },
        { remoteAddress: '172.18.0.5', headers: forwarded },
      ])
      expect(found).toHaveLength(1)
      expect(found[0]?.from).toBe('172.18.0.4')
      expect(found[0]?.msg).toContain('TRUSTED_PROXIES')
    })

    it('stays quiet for a trusted peer, a public peer or no header', async () => {
      const found = await warnings([
        { remoteAddress: '127.0.0.1', headers: forwarded },
        { remoteAddress: '8.8.8.8', headers: forwarded },
        { remoteAddress: '172.18.0.4', headers: {} },
      ])
      expect(found).toEqual([])
    })
  })
})
