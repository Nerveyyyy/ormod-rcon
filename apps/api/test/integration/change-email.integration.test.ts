import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  cookieOf,
  createAccount,
  signIn,
  startApp,
} from '../helpers/integration.js'

const OWNER_PASSWORD = 'owner-test-password'
const MEMBER_PASSWORD = 'member-test-password'

describe('change email', () => {
  let app: FastifyInstance

  beforeAll(async () => {
    const started = await startApp()
    app = started.app
    await createAccount(app, {
      email: 'admin@ormod.local',
      password: OWNER_PASSWORD,
      mustChangePassword: true,
    })
  }, 180_000)

  afterAll(async () => {
    await app?.close()
  })

  const changeEmail = (cookie: string, payload: Record<string, unknown>) => {
    return app.inject({
      method: 'POST',
      url: '/api/auth/change-email',
      headers: { cookie },
      payload,
    })
  }

  const me = async (cookie: string) => {
    const res = await app.inject({
      method: 'GET',
      url: '/api/auth/get-session',
      headers: { cookie },
    })
    return res.json().user
  }

  it('blocks a forced owner until the password is changed', async () => {
    const { cookie } = await signIn(app, 'admin@ormod.local', OWNER_PASSWORD)
    const res = await changeEmail(cookie, {
      newEmail: 'first@example.com',
      password: OWNER_PASSWORD,
    })
    expect(res.statusCode).toBe(403)
    expect(res.json().code).toBe('PASSWORD_CHANGE_REQUIRED')

    const session = await app.auth.api.getSession({
      headers: new Headers({ cookie }),
    })
    expect(session?.user.email).toBe('admin@ormod.local')
  })

  it('answers 401 to an anonymous request for an existing email', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/change-email',
      payload: { newEmail: 'admin@ormod.local', password: 'whatever' },
    })
    expect(res.statusCode).toBe(401)
  })

  it('re-checks the password for a normal member', async () => {
    await createAccount(app, {
      email: 'member@example.com',
      password: MEMBER_PASSWORD,
      role: 'member',
    })
    const { cookie } = await signIn(app, 'member@example.com', MEMBER_PASSWORD)

    const wrong = await changeEmail(cookie, {
      newEmail: 'moved@example.com',
      password: 'not-the-password',
    })
    expect(wrong.statusCode).toBe(400)
    expect(wrong.json().code).toBe('INVALID_PASSWORD')

    const missing = await changeEmail(cookie, { newEmail: 'moved@example.com' })
    expect(missing.statusCode).toBe(400)
    expect(missing.json().code).toBe('INVALID_PASSWORD')
    expect((await me(cookie)).email).toBe('member@example.com')

    const taken = await changeEmail(cookie, {
      newEmail: 'admin@ormod.local',
      password: MEMBER_PASSWORD,
    })
    expect(taken.statusCode).toBe(409)
    expect(taken.json().code).toBe('EMAIL_IN_USE')

    const ok = await changeEmail(cookie, {
      newEmail: 'moved@example.com',
      password: MEMBER_PASSWORD,
    })
    expect(ok.statusCode).toBe(200)
    expect((await me(cookie)).email).toBe('moved@example.com')

    const fresh = await signIn(app, 'moved@example.com', MEMBER_PASSWORD)
    expect(fresh.res.statusCode).toBe(200)
    const old = await signIn(app, 'member@example.com', MEMBER_PASSWORD)
    expect(old.res.statusCode).toBe(401)
    expect(old.res.json().code).toBe('INVALID_EMAIL_OR_PASSWORD')
  })

  it('treats an existing email as taken whatever its case', async () => {
    await createAccount(app, {
      email: 'case@example.com',
      password: MEMBER_PASSWORD,
      role: 'member',
    })
    const { cookie } = await signIn(app, 'case@example.com', MEMBER_PASSWORD)
    const res = await changeEmail(cookie, {
      newEmail: 'Admin@Ormod.Local',
      password: MEMBER_PASSWORD,
    })
    expect(res.statusCode).toBe(409)
    expect(res.json().code).toBe('EMAIL_IN_USE')
    expect((await me(cookie)).email).toBe('case@example.com')
  })

  it('lets the owner change email after changing the password', async () => {
    const { cookie } = await signIn(app, 'admin@ormod.local', OWNER_PASSWORD)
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
    const renewed = cookieOf(changed.headers['set-cookie'])

    const res = await changeEmail(renewed, {
      newEmail: 'owner@example.com',
      password: 'newpassword123',
    })
    expect(res.statusCode).toBe(200)
    expect((await me(renewed)).email).toBe('owner@example.com')
  })
})
