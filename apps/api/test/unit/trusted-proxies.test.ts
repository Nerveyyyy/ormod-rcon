import Fastify from 'fastify'
import { describe, expect, it } from 'vitest'
import {
  DEFAULT_TRUSTED_PROXIES,
  parseTrustedProxies,
} from '../../src/lib/trusted-proxies.js'

describe('parseTrustedProxies', () => {
  it('falls back to loopback only', () => {
    expect(parseTrustedProxies(undefined)).toEqual(DEFAULT_TRUSTED_PROXIES)
    expect(parseTrustedProxies('  ')).toEqual(DEFAULT_TRUSTED_PROXIES)
  })

  it('splits and trims a comma separated list', () => {
    expect(parseTrustedProxies('1.2.3.4, 10.1.0.0/16')).toEqual([
      '1.2.3.4',
      '10.1.0.0/16',
    ])
  })
})

describe('trustProxy', () => {
  const clientIp = async (remoteAddress: string, raw?: string) => {
    const app = Fastify({ trustProxy: parseTrustedProxies(raw) })
    app.get('/ip', async (request) => {
      return request.ip
    })
    const res = await app.inject({
      method: 'GET',
      url: '/ip',
      remoteAddress,
      headers: { 'x-forwarded-for': '203.0.113.7' },
    })
    await app.close()
    return res.body
  }

  it('ignores x-forwarded-for from an untrusted address', async () => {
    expect(await clientIp('8.8.8.8')).toBe('8.8.8.8')
  })

  it('ignores x-forwarded-for from a private-range peer by default', async () => {
    expect(await clientIp('10.0.0.5')).toBe('10.0.0.5')
    expect(await clientIp('172.18.0.1')).toBe('172.18.0.1')
    expect(await clientIp('192.168.1.9')).toBe('192.168.1.9')
  })

  it('uses x-forwarded-for from a trusted address', async () => {
    expect(await clientIp('127.0.0.1')).toBe('203.0.113.7')
    expect(await clientIp('::1')).toBe('203.0.113.7')
  })

  it('honours a custom list over the defaults', async () => {
    expect(await clientIp('10.0.0.5', '198.51.100.0/24')).toBe('10.0.0.5')
    expect(await clientIp('198.51.100.9', '198.51.100.0/24')).toBe(
      '203.0.113.7'
    )
  })
})
