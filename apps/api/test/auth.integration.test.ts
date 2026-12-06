import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  type Containers,
  cookieOf,
  createAccount,
  signIn,
  startApp,
} from './helpers/integration.js'

const RUN = process.env.RUN_DB_TESTS === '1'
const OWNER_PASSWORD = 'owner-test-password'

describe.skipIf(!RUN)('first-time setup', () => {
  let containers: Containers
  let app: FastifyInstance

  beforeAll(async () => {
    const started = await startApp()
    app = started.app
    containers = started.containers
    await createAccount(app, {
      email: 'admin@ormod.local',
      password: OWNER_PASSWORD,
      mustChangePassword: true,
    })
  }, 180_000)

  afterAll(async () => {
    await app?.close()
    await containers?.stop()
  })

  let ownerCookie = ''
  const ownerSession = async () => {
    if (!ownerCookie) {
      ownerCookie = (await signIn(app, 'admin@ormod.local', OWNER_PASSWORD))
        .cookie
    }
    return ownerCookie
  }

  it('rejects public sign-up', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/sign-up/email',
      payload: {
        name: 'Intruder',
        email: 'intruder@example.com',
        password: 'password1234',
      },
    })
    expect(res.statusCode).toBeGreaterThanOrEqual(400)
  })

  it('rejects a cross-site write that carries the owner session', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/change-password',
      headers: {
        cookie: await ownerSession(),
        origin: 'https://evil.example.com',
      },
      payload: {},
    })
    expect(res.statusCode).toBe(403)
    expect(res.json()).toMatchObject({ code: 'ORIGIN_NOT_ALLOWED' })
  })

  it('signs in as the owner', async () => {
    const { res, cookie } = await signIn(
      app,
      'admin@ormod.local',
      OWNER_PASSWORD
    )
    expect(res.statusCode).toBe(200)
    expect(cookie).toBeTruthy()

    const session = await app.auth.api.getSession({
      headers: new Headers({ cookie }),
    })
    expect(session?.user.email).toBe('admin@ormod.local')
  })

  it('reports mustChangePassword for a forced owner', async () => {
    const cookie = await ownerSession()
    const me = await app.inject({
      method: 'GET',
      url: '/api/auth/get-session',
      headers: { cookie },
    })
    expect(me.statusCode).toBe(200)
    expect(me.json().user.mustChangePassword).toBe(true)
  })

  it('keeps mustChangePassword true after a failed password change', async () => {
    const cookie = await ownerSession()

    const changed = await app.inject({
      method: 'POST',
      url: '/api/auth/change-password',
      headers: { cookie },
      payload: {
        currentPassword: 'wrongpassword',
        newPassword: 'newpassword123',
      },
    })
    expect(changed.statusCode).toBeGreaterThanOrEqual(400)

    const me = await app.inject({
      method: 'GET',
      url: '/api/auth/get-session',
      headers: { cookie },
    })
    expect(me.statusCode).toBe(200)
    expect(me.json().user.mustChangePassword).toBe(true)
  })

  it('blocks other routes until the password is changed', async () => {
    const cookie = await ownerSession()
    for (const [method, url] of [
      ['GET', '/api/docs/json'],
      ['GET', '/api/auth/organization/list'],
    ] as const) {
      const res = await app.inject({ method, url, headers: { cookie } })
      expect(res.statusCode).toBe(403)
      expect(res.json().code).toBe('PASSWORD_CHANGE_REQUIRED')
    }
    const session = await app.inject({
      method: 'GET',
      url: '/api/auth/get-session',
      headers: { cookie },
    })
    expect(session.statusCode).toBe(200)
  })

  it('clears mustChangePassword after a password change', async () => {
    const cookie = await ownerSession()

    const changed = await app.inject({
      method: 'POST',
      url: '/api/auth/change-password',
      headers: { cookie },
      payload: {
        currentPassword: OWNER_PASSWORD,
        newPassword: 'newpassword123',
      },
    })
    expect(changed.statusCode).toBe(200)
    // the change ends every session, this one included, and sets a new one
    ownerCookie = cookieOf(changed.headers['set-cookie'])

    const me = await app.inject({
      method: 'GET',
      url: '/api/auth/get-session',
      headers: { cookie: ownerCookie },
    })
    expect(me.json().user.mustChangePassword).toBe(false)

    const docs = await app.inject({
      method: 'GET',
      url: '/api/docs/json',
      headers: { cookie: ownerCookie },
    })
    expect(docs.statusCode).toBe(200)
  })
})
