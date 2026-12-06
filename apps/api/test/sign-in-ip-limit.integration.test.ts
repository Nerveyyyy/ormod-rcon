import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { type Containers, startApp } from './helpers/integration.js'

const RUN = process.env.RUN_DB_TESTS === '1'

describe.skipIf(!RUN)('sign-in rate limit per ip', () => {
  let containers: Containers
  let app: FastifyInstance
  let n = 0

  beforeAll(async () => {
    // better-auth rate limits only outside development, and skips its origin
    // check under test, so run as production
    const started = await startApp({ NODE_ENV: 'production' })
    app = started.app
    containers = started.containers
  }, 180_000)

  afterAll(async () => {
    await app?.close()
    await containers?.stop()
  })

  const attempt = (remoteAddress: string) => {
    n += 1
    return app.inject({
      method: 'POST',
      url: '/api/auth/sign-in/email',
      remoteAddress,
      payload: { email: `nobody${n}@example.com`, password: 'wrong-password' },
    })
  }

  it('answers 429 after repeated bad sign-ins from one ip only', async () => {
    const codes: number[] = []
    for (let i = 0; i < 5; i++) {
      codes.push((await attempt('203.0.113.10')).statusCode)
    }
    expect(codes.slice(0, 3)).toEqual([401, 401, 401])
    expect(codes.slice(3)).toEqual([429, 429])

    expect((await attempt('203.0.113.11')).statusCode).toBe(401)
  })
})
