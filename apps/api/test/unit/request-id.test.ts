import Fastify from 'fastify'
import { describe, expect, it } from 'vitest'
import { requestIdGenerator } from '../../src/lib/request-id.js'
import { parseTrustedProxies } from '../../src/lib/trusted-proxies.js'

describe('request id', () => {
  const idFor = async (
    remoteAddress: string,
    requestId: string,
    trustedProxies?: string
  ) => {
    const app = Fastify({
      genReqId: requestIdGenerator(parseTrustedProxies(trustedProxies)),
    })
    app.get('/id', async (request) => {
      return request.id
    })
    const res = await app.inject({
      method: 'GET',
      url: '/id',
      remoteAddress,
      headers: { 'x-request-id': requestId },
    })
    await app.close()
    return res.body
  }

  it('keeps the id from a trusted proxy', async () => {
    expect(await idFor('127.0.0.1', 'edge-123.abc:9')).toBe('edge-123.abc:9')
    expect(await idFor('198.51.100.9', 'edge-1', '198.51.100.0/24')).toBe(
      'edge-1'
    )
  })

  it('generates its own for a private-range peer by default', async () => {
    expect(await idFor('10.0.0.5', 'spoofed')).not.toBe('spoofed')
  })

  it('generates its own for a direct client', async () => {
    const id = await idFor('8.8.8.8', 'spoofed')
    expect(id).not.toBe('spoofed')
    expect(id).toMatch(/^[0-9a-f-]{36}$/)
  })

  it('generates its own when the proxy list excludes the sender', async () => {
    expect(await idFor('10.0.0.5', 'edge-1', '198.51.100.0/24')).not.toBe(
      'edge-1'
    )
  })

  it('rejects ids that are too long or use unsafe characters', async () => {
    for (const bad of ['a'.repeat(129), 'two words', 'line\tbreak', '<b>']) {
      expect(await idFor('10.0.0.5', bad)).not.toBe(bad)
    }
  })
})
