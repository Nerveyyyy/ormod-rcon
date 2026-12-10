import type { FastifyInstance } from 'fastify'
import { eq, user } from '@ormod/database'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  cookieOf,
  createAccount,
  enableTotp,
  signIn,
  startApp,
  totpCode,
} from '../helpers/integration.js'

const OWNER_PASSWORD = 'owner-test-password'

describe('first-time setup', () => {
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
    expect(res.statusCode).toBe(400)
    expect(res.json().code).toBe('EMAIL_PASSWORD_SIGN_UP_DISABLED')

    const rows = await app.db
      .select({ id: user.id })
      .from(user)
      .where(eq(user.email, 'intruder@example.com'))
    expect(rows).toEqual([])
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

    const setCookie = res.headers['set-cookie']
    expect(Array.isArray(setCookie)).toBe(true)
    const sessionCookie = (setCookie as string[]).find((c) => {
      return c.startsWith('ormod.session_token=')
    })
    expect(sessionCookie).toMatch(/; HttpOnly/i)
    expect(sessionCookie).not.toMatch(/; Secure/i)
    expect(sessionCookie).toMatch(/; SameSite=Lax/i)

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
    expect(changed.statusCode).toBe(400)
    expect(changed.json().code).toBe('INVALID_PASSWORD')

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

  it('keeps update-user off', async () => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/update-user',
      headers: { cookie: await ownerSession() },
      payload: { name: 'Owner' },
    })
    expect(res.statusCode).toBe(404)
  })
})

describe('two-factor sign-in and sign-out', () => {
  let app: FastifyInstance
  const PASSWORD = 'member-test-password'
  const SECRET = 'totp-secret-for-the-auth-test'
  const BACKUP_CODE = 'abcde-12345'

  const twoFactorSignIn = async () => {
    const { res, cookie } = await signIn(app, 'totp@example.com', PASSWORD)
    expect(res.json().twoFactorRedirect).toBe(true)
    return cookie
  }

  const expectSignedOut = async (cookie: string) => {
    const session = await app.inject({
      method: 'GET',
      url: '/api/auth/get-session',
      headers: { cookie },
    })
    expect(session.json()).toBeNull()
    const servers = await app.inject({
      method: 'GET',
      url: '/api/servers',
      headers: { cookie },
    })
    expect(servers.statusCode).toBe(401)
  }

  const verify = (path: string, cookie: string, code: string) => {
    return app.inject({
      method: 'POST',
      url: `/api/auth/two-factor/${path}`,
      headers: { cookie },
      payload: { code },
    })
  }

  beforeAll(async () => {
    const started = await startApp()
    app = started.app
    await createAccount(app, {
      email: 'owner@ormod.local',
      password: PASSWORD,
    })
    const userId = await createAccount(app, {
      email: 'totp@example.com',
      password: PASSWORD,
      role: 'member',
    })
    await enableTotp(app, userId, SECRET, [BACKUP_CODE])
  }, 180_000)

  afterAll(async () => {
    await app?.close()
  })

  it('holds the session back until a valid totp code', async () => {
    const challenge = await twoFactorSignIn()
    await expectSignedOut(challenge)

    const verified = await verify('verify-totp', challenge, totpCode(SECRET))
    expect(verified.statusCode).toBe(200)
    const cookie = cookieOf(verified.headers['set-cookie'])

    const servers = await app.inject({
      method: 'GET',
      url: '/api/servers',
      headers: { cookie },
    })
    expect(servers.statusCode).toBe(200)
  })

  it('holds the session back until a valid backup code', async () => {
    const challenge = await twoFactorSignIn()
    await expectSignedOut(challenge)

    const verified = await verify('verify-backup-code', challenge, BACKUP_CODE)
    expect(verified.statusCode).toBe(200)
    const cookie = cookieOf(verified.headers['set-cookie'])

    const servers = await app.inject({
      method: 'GET',
      url: '/api/servers',
      headers: { cookie },
    })
    expect(servers.statusCode).toBe(200)
  })

  it('refuses a wrong totp code and a wrong backup code', async () => {
    const challenge = await twoFactorSignIn()
    const wrongTotp = await verify('verify-totp', challenge, '000000')
    expect(wrongTotp.statusCode).toBe(401)
    expect(wrongTotp.json().code).toBe('INVALID_CODE')
    const wrongBackup = await verify(
      'verify-backup-code',
      challenge,
      'zzzzz-99999'
    )
    expect(wrongBackup.statusCode).toBe(401)
    expect(wrongBackup.json().code).toBe('INVALID_BACKUP_CODE')
    await expectSignedOut(challenge)
  })

  it('ends the session on sign-out', async () => {
    const { cookie } = await signIn(app, 'owner@ormod.local', PASSWORD)
    const before = await app.inject({
      method: 'GET',
      url: '/api/servers',
      headers: { cookie },
    })
    expect(before.statusCode).toBe(200)

    const out = await app.inject({
      method: 'POST',
      url: '/api/auth/sign-out',
      headers: { cookie },
      payload: {},
    })
    expect(out.statusCode).toBe(200)
    const cleared = (out.headers['set-cookie'] as string[]).find((c) => {
      return c.startsWith('ormod.session_token=')
    })
    expect(cleared).toMatch(/Max-Age=0/i)

    await expectSignedOut(cookie)
  })
})
