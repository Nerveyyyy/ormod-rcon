import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { type Containers, startApp } from './helpers/integration.js'

const RUN = process.env.RUN_DB_TESTS === '1'

describe.skipIf(!RUN)('app boot', () => {
  let containers: Containers
  let app: FastifyInstance
  const warnings: Error[] = []
  const onWarning = (warning: Error) => {
    warnings.push(warning)
  }

  beforeAll(async () => {
    process.on('warning', onWarning)
    const started = await startApp()
    app = started.app
    containers = started.containers
  }, 180_000)

  afterAll(async () => {
    process.off('warning', onWarning)
    await app?.close()
    await containers?.stop()
  })

  it('boots without a fastify deprecation warning', () => {
    const fastify = warnings.filter((w) => {
      return String((w as { code?: string }).code).startsWith('FST')
    })
    expect(fastify).toEqual([])
  })

  it('keeps connections alive past a proxy idle timeout', () => {
    const { keepAliveTimeout, headersTimeout, requestTimeout } = app.server
    expect(keepAliveTimeout).toBeGreaterThanOrEqual(65_000)
    expect(headersTimeout).toBeGreaterThan(keepAliveTimeout)
    expect(requestTimeout).toBeGreaterThanOrEqual(headersTimeout)
  })

  it('echoes the request id on success, 404 and 401', async () => {
    for (const [url, status] of [
      ['/api/health', 200],
      ['/api/nope', 404],
      ['/api/docs/json', 401],
    ] as const) {
      const res = await app.inject(url)
      expect(res.statusCode).toBe(status)
      expect(res.headers['x-request-id']).toMatch(/^[0-9a-f-]{36}$/)
    }
  })

  it('reports readiness with the dependency and server stats', async () => {
    const res = await app.inject('/api/ready')
    expect(res.statusCode).toBe(200)
    expect(res.json()).toEqual({
      status: 'ready',
      database: true,
      redis: true,
      server: {
        eventLoopDelay: expect.any(Number),
        eventLoopUtilized: expect.any(Number),
        rssBytes: expect.any(Number),
        heapUsed: expect.any(Number),
      },
    })
  })

  it('echoes the id a trusted proxy sent', async () => {
    const res = await app.inject({
      url: '/api/nope',
      headers: { 'x-request-id': 'edge-1' },
    })
    expect(res.headers['x-request-id']).toBe('edge-1')
  })
})
