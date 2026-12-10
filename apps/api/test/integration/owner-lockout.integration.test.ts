import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createAccount, startApp } from '../helpers/integration.js'

const OWNER_PASSWORD = 'owner-test-password'
const OWNER = 'admin@ormod.local'

describe('owner sign-in', () => {
  let app: FastifyInstance

  beforeAll(async () => {
    // better-auth rate limits only outside development
    const started = await startApp({ NODE_ENV: 'production' })
    app = started.app
    await createAccount(app, { email: OWNER, password: OWNER_PASSWORD })
  }, 180_000)

  afterAll(async () => {
    await app?.close()
  })

  const attempt = (remoteAddress: string, password: string) => {
    return app.inject({
      method: 'POST',
      url: '/api/auth/sign-in/email',
      remoteAddress,
      payload: { email: OWNER, password },
    })
  }

  it('is never locked out by wrong attempts from other addresses', async () => {
    for (let i = 1; i <= 10; i++) {
      const ip = `198.51.100.${i}`
      expect((await attempt(ip, 'wrong-password')).statusCode).not.toBe(200)
      expect((await attempt(ip, 'wrong-password')).statusCode).not.toBe(200)
    }

    const codes: number[] = []
    for (let i = 0; i < 5; i++) {
      codes.push((await attempt('203.0.113.99', 'wrong-password')).statusCode)
    }
    expect(codes).toContain(429)

    const owner = await attempt('192.0.2.50', OWNER_PASSWORD)
    expect(owner.statusCode).toBe(200)
  })
})
