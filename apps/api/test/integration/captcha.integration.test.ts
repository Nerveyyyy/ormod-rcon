import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import {
  createAccount,
  startApp,
  TEST_PASSWORD,
} from '../helpers/integration.js'

const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'

describe('POST /api/auth/sign-in/email', () => {
  let app: FastifyInstance
  const realFetch = globalThis.fetch

  beforeAll(async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = input instanceof Request ? input.url : String(input)
      if (url.startsWith(VERIFY_URL)) {
        return Response.json({ success: true })
      }
      return realFetch(input, init)
    })
    const started = await startApp({
      TURNSTILE_SITE_KEY: 'site-key',
      TURNSTILE_SECRET_KEY: 'secret-key',
    })
    app = started.app
    await createAccount(app, {
      email: 'owner@ormod.local',
      password: TEST_PASSWORD,
    })
  }, 180_000)

  afterAll(async () => {
    await app?.close()
    vi.restoreAllMocks()
  })

  const signIn = (headers: Record<string, string> = {}) => {
    return app.inject({
      method: 'POST',
      url: '/api/auth/sign-in/email',
      headers,
      payload: { email: 'owner@ormod.local', password: TEST_PASSWORD },
    })
  }

  it('rejects a sign-in with no token', async () => {
    const res = await signIn()
    expect(res.statusCode).toBe(400)
    expect(res.json().code).toBe('MISSING_RESPONSE')
  })

  it('signs in with a token', async () => {
    const res = await signIn({ 'x-captcha-response': 'token' })
    expect(res.statusCode).toBe(200)
  })

  it('allows the turnstile origin in the CSP', async () => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/auth/get-session',
    })
    const csp = String(res.headers['content-security-policy'])
    expect(csp).toContain("script-src 'self' https://challenges.cloudflare.com")
    expect(csp).toContain("frame-src 'self' https://challenges.cloudflare.com")
  })
})
