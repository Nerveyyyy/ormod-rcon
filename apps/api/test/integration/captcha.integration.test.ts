import { eq, invitation, user } from '@ormod/database'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import {
  call,
  cookieOf,
  createAccount,
  signIn as signInAs,
  startApp,
  TEST_PASSWORD,
} from '../helpers/integration.js'

const VERIFY_URL = 'https://challenges.cloudflare.com/turnstile/v0/siteverify'

// invites an address as the owner and signs it up
const invite = async (
  app: FastifyInstance,
  owner: string,
  email: string
): Promise<string> => {
  const res = await call(
    app,
    owner,
    'POST',
    '/api/auth/organization/invite-member',
    { email, role: 'member' }
  )
  expect(res.statusCode).toBe(200)
  return res.json().id
}

const signUp = (
  app: FastifyInstance,
  email: string,
  invitationId: string,
  headers: Record<string, string> = {},
  url = '/api/auth/sign-up/email'
) => {
  return app.inject({
    method: 'POST',
    url,
    headers,
    payload: { name: 'New', email, password: TEST_PASSWORD, invitationId },
  })
}

const statusOf = async (app: FastifyInstance, id: string) => {
  const [row] = await app.db
    .select({ status: invitation.status })
    .from(invitation)
    .where(eq(invitation.id, id))
  return row?.status
}

describe('turnstile', () => {
  let app: FastifyInstance
  const realFetch = globalThis.fetch

  beforeAll(async () => {
    vi.spyOn(globalThis, 'fetch').mockImplementation(async (input, init) => {
      const url = input instanceof Request ? input.url : String(input)
      if (url.startsWith(VERIFY_URL)) {
        const { response } = JSON.parse(String(init?.body))
        return Response.json({ success: response !== 'bad-token' })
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

  describe('invited sign-up', () => {
    let owner = ''

    beforeAll(async () => {
      const res = await signIn({ 'x-captcha-response': 'token' })
      owner = cookieOf(res.headers['set-cookie'])
    })

    it('rejects a missing or failed token and keeps the invitation', async () => {
      const email = 'invited@example.com'
      const id = await invite(app, owner, email)

      const missing = await signUp(app, email, id)
      expect(missing.statusCode).toBe(400)
      expect(missing.json().code).toBe('MISSING_RESPONSE')
      const failed = await signUp(app, email, id, {
        'x-captcha-response': 'bad-token',
      })
      expect(failed.statusCode).toBe(403)
      expect(failed.json().code).toBe('VERIFICATION_FAILED')

      expect(await statusOf(app, id)).toBe('pending')
      const created = await app.db
        .select()
        .from(user)
        .where(eq(user.email, email))
      expect(created).toHaveLength(0)

      const passed = await signUp(app, email, id, {
        'x-captcha-response': 'token',
      })
      expect(passed.statusCode).toBe(200)
      expect(await statusOf(app, id)).toBe('accepted')
    })

    it.each([
      ['a', '/api/auth/sign-up%2Femail'],
      ['b', '/api/auth/sign-%75p/email'],
      ['c', '/api/auth//sign-up/email'],
      ['d', '/api/auth/sign-up/email/'],
    ])(
      'creates no account for %s without a token through %s',
      async (name, url) => {
        const email = `${name}@example.com`
        const id = await invite(app, owner, email)
        const res = await signUp(app, email, id, {}, url)
        expect(res.statusCode).toBeGreaterThanOrEqual(400)
        expect(await statusOf(app, id)).toBe('pending')
      }
    )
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

describe('without turnstile keys', () => {
  let app: FastifyInstance

  beforeAll(async () => {
    const started = await startApp({
      TURNSTILE_SITE_KEY: '',
      TURNSTILE_SECRET_KEY: '',
    })
    app = started.app
    await createAccount(app, {
      email: 'owner@ormod.local',
      password: TEST_PASSWORD,
    })
  }, 180_000)

  afterAll(async () => {
    await app?.close()
  })

  it('signs an invited member up with no token', async () => {
    const { cookie } = await signInAs(app, 'owner@ormod.local', TEST_PASSWORD)
    const email = 'invited@example.com'
    const id = await invite(app, cookie, email)
    expect((await signUp(app, email, id)).statusCode).toBe(200)
    expect(await statusOf(app, id)).toBe('accepted')
  })
})
