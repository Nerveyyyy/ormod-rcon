import { Writable } from 'node:stream'
import rateLimit from '@fastify/rate-limit'
import sensible from '@fastify/sensible'
import type { FastifyBaseLogger, FastifyInstance } from 'fastify'
import Fastify from 'fastify'
import { pino } from 'pino'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { RequestLogController } from '../../src/lib/logger.js'
import { errorHandler } from '../../src/lib/server.js'

const lines: Record<string, unknown>[] = []
const stream = new Writable({
  write(chunk, _encoding, done) {
    lines.push(JSON.parse(String(chunk)))
    done()
  },
})

let app: FastifyInstance

beforeAll(async () => {
  app = Fastify({
    loggerInstance: pino({ level: 'debug' }, stream) as FastifyBaseLogger,
    logController: new RequestLogController(),
  })
  app.setErrorHandler(errorHandler)
  await app.register(sensible)
  await app.register(rateLimit, { max: 1000 })
  app.get('/api/health', async () => {
    return { status: 'ok' }
  })
  app.get('/api/ok', async () => {
    return { ok: true }
  })
  app.get('/api/denied', async () => {
    throw app.httpErrors.forbidden()
  })
  app.get('/api/boom', async () => {
    throw new Error('boom')
  })
  app.get('/api/busy', async () => {
    throw Object.assign(new Error('Server under pressure'), {
      statusCode: 503,
      code: 'FST_UNDER_PRESSURE',
    })
  })
  app.get('/api/limited', { config: { rateLimit: { max: 1 } } }, async () => {
    return { ok: true }
  })
  await app.ready()
})

afterAll(async () => {
  await app.close()
})

const completed = async (
  url: string,
  remoteAddress = '203.0.113.9'
): Promise<Record<string, unknown>> => {
  lines.length = 0
  await app.inject({ url, remoteAddress })
  const found = lines.filter((line) => {
    return line.msg === 'request completed'
  })
  expect(found).toHaveLength(1)
  return found[0] as Record<string, unknown>
}

describe('request log controller', () => {
  it('logs a 2xx at info with method, path, status, duration and ip', async () => {
    const line = await completed('/api/ok?code=secret')
    expect(line).toMatchObject({
      level: 30,
      method: 'GET',
      url: '/api/ok',
      statusCode: 200,
      ip: '203.0.113.9',
    })
    expect(typeof line.durationMs).toBe('number')
    expect(JSON.stringify(line)).not.toContain('secret')
  })

  it('logs a 2xx on the health route at debug', async () => {
    const line = await completed('/api/health')
    expect(line).toMatchObject({ level: 20, statusCode: 200 })
  })

  it('logs a thrown 4xx at warn', async () => {
    const line = await completed('/api/denied')
    expect(line).toMatchObject({ level: 40, statusCode: 403 })
  })

  it('logs a thrown 5xx at error', async () => {
    const line = await completed('/api/boom')
    expect(line).toMatchObject({ level: 50, statusCode: 500 })
  })

  it('logs a pressure 503 at warn with no stack', async () => {
    const line = await completed('/api/busy')
    expect(line).toMatchObject({ level: 40, statusCode: 503 })
    expect(
      lines.every((entry) => {
        return entry.level === 40
      })
    ).toBe(true)
    expect(JSON.stringify(lines)).not.toContain('"stack"')
  })

  it('logs a 404 at warn', async () => {
    const line = await completed('/api/nope')
    expect(line).toMatchObject({ level: 40, statusCode: 404 })
  })

  it('logs a rate limited 429 at warn', async () => {
    await completed('/api/limited', '203.0.113.10')
    const line = await completed('/api/limited', '203.0.113.10')
    expect(line).toMatchObject({ level: 40, statusCode: 429 })
  })

  it('does not log the incoming request', async () => {
    lines.length = 0
    await app.inject('/api/ok')
    expect(
      lines.map((line) => {
        return line.msg
      })
    ).not.toContain('incoming request')
  })
})
