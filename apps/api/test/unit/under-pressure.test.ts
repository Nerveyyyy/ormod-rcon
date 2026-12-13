import { Writable } from 'node:stream'
import {
  serializerCompiler,
  validatorCompiler,
} from '@fastify/type-provider-zod'
import type { FastifyBaseLogger, FastifyInstance } from 'fastify'
import Fastify from 'fastify'
import { pino } from 'pino'
import { afterEach, describe, expect, it, vi } from 'vitest'
import { errorHandler } from '../../src/lib/server.js'
import underPressure, {
  autoConfig,
} from '../../src/plugins/external/underpressure.js'
import health from '../../src/routes/health/index.js'

const lines: Record<string, unknown>[] = []
const stream = new Writable({
  write(chunk, _encoding, done) {
    lines.push(JSON.parse(String(chunk)))
    done()
  },
})

let app: FastifyInstance

const build = async (options: Record<string, unknown>) => {
  lines.length = 0
  app = Fastify({
    loggerInstance: pino({ level: 'info' }, stream) as FastifyBaseLogger,
  })
  app.setValidatorCompiler(validatorCompiler)
  app.setSerializerCompiler(serializerCompiler)
  app.setErrorHandler(errorHandler)
  await app.register(underPressure, { ...autoConfig(), ...options })
  await app.register(health, { prefix: '/api/health' })
  app.get('/api/other', async () => {
    return { ok: true }
  })
  await app.ready()
}

afterEach(async () => {
  await app.close()
})

describe('under pressure', () => {
  it('keeps /api/health up and sheds other routes', async () => {
    await build({ maxRssBytes: 1, sampleInterval: 10 })
    await vi.waitFor(() => {
      return expect(app.isUnderPressure()).toBe(true)
    })

    const ok = await app.inject('/api/health')
    expect(ok.statusCode).toBe(200)

    lines.length = 0
    const shed = await app.inject('/api/other')
    expect(shed.statusCode).toBe(503)
    expect(shed.json().code).toBe('FST_UNDER_PRESSURE')

    const logged = lines.find((line) => {
      return line.msg === shed.json().message
    })
    expect(logged).toMatchObject({ level: 40 })
    expect(logged).not.toHaveProperty('err')
  })

  it('judges the event loop per interval, not since boot', async () => {
    await build({ maxEventLoopUtilization: 0.3, sampleInterval: 100 })
    const until = Date.now() + 600
    while (Date.now() < until) {
      // hold the event loop busy
    }
    await vi.waitFor(() => {
      return expect(app.isUnderPressure()).toBe(true)
    })
    await vi.waitFor(
      () => {
        return expect(app.isUnderPressure()).toBe(false)
      },
      {
        timeout: 800,
      }
    )
  })
})
