import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createAccount, startApp } from '../helpers/integration.js'

describe('POST /api/auth/sign-in/email', () => {
  let app: FastifyInstance
  let n = 0

  beforeAll(async () => {
    // better-auth rate limits only outside development, and skips its origin
    // check under test, so run as production
    const started = await startApp({ NODE_ENV: 'production' })
    app = started.app
  }, 180_000)

  afterAll(async () => {
    await app?.close()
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

  it('answers 429 on the fourth two-factor verify from one ip', async () => {
    const codes: number[] = []
    for (let i = 0; i < 4; i++) {
      const res = await app.inject({
        method: 'POST',
        url: '/api/auth/two-factor/verify-totp',
        remoteAddress: '203.0.113.20',
        payload: { code: '000000' },
      })
      codes.push(res.statusCode)
    }
    expect(codes.slice(0, 3)).not.toContain(429)
    expect(codes[3]).toBe(429)
  })

  it('sets a secure, http-only, lax session cookie in production', async () => {
    await createAccount(app, {
      email: 'cookie@example.com',
      password: 'cookie-test-password',
    })
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/sign-in/email',
      remoteAddress: '203.0.113.30',
      payload: {
        email: 'cookie@example.com',
        password: 'cookie-test-password',
      },
    })
    expect(res.statusCode).toBe(200)
    const sessionCookie = (res.headers['set-cookie'] as string[]).find((c) => {
      return c.startsWith('__Secure-ormod.session_token=')
    })
    expect(sessionCookie).toMatch(/; HttpOnly/i)
    expect(sessionCookie).toMatch(/; Secure/i)
    expect(sessionCookie).toMatch(/; SameSite=Lax/i)
  })
})
