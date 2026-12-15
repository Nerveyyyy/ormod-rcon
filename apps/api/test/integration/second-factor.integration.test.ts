import { resetOwnerPassword } from '@ormod/auth'
import {
  eq,
  member,
  organization,
  organizationSettings,
  passkey,
  session,
  user,
} from '@ormod/database'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest'
import {
  asMember,
  asUser,
  call,
  cookieOf,
  createAccount,
  enableTotp,
  insertServer,
  signIn,
  startApp,
  TEST_PASSWORD,
  totpCode,
} from '../helpers/integration.js'
import { addPasskey, signInWithPasskey } from '../helpers/passkey.js'

const SECRET = 'totp-secret-for-this-test-file-1'
const BACKUP_CODES = ['aaaaa-bbbbb', 'ccccc-ddddd']

describe('requiring a second factor', () => {
  let app: FastifyInstance
  let organizationId = ''
  let serverId = ''
  let owner = ''
  let ownerId = ''
  let admin = ''
  let accounts = 0

  const require2fa = async (on: boolean): Promise<void> => {
    const values = {
      newAccountDays: 30,
      alertCount: 3,
      alertWindowDays: 7,
      requireSecondFactor: on,
    }
    await app.db
      .insert(organizationSettings)
      .values({ organizationId, ...values })
      .onConflictDoUpdate({
        target: organizationSettings.organizationId,
        set: values,
      })
  }

  const userIdOf = async (email: string): Promise<string> => {
    const [row] = await app.db
      .select({ id: user.id })
      .from(user)
      .where(eq(user.email, email))
    return row?.id ?? ''
  }

  const newAccount = async (role = 'member') => {
    accounts += 1
    const email = `account${accounts}@example.com`
    const userId = await createAccount(app, {
      email,
      password: TEST_PASSWORD,
      role,
    })
    return { email, userId }
  }

  const sessionsOf = (userId: string) => {
    return app.db.select().from(session).where(eq(session.userId, userId))
  }

  const write = (cookie: string) => {
    return call(app, cookie, 'PATCH', `/api/servers/${serverId}`, {
      name: 'Renamed',
    })
  }

  const passwordSignIn = (email: string, cookie = '') => {
    return app.inject({
      method: 'POST',
      url: '/api/auth/sign-in/email',
      headers: { cookie },
      payload: { email, password: TEST_PASSWORD },
    })
  }

  beforeAll(async () => {
    const started = await startApp()
    app = started.app
    owner = await asUser(app, 'owner')
    admin = await asUser(app, 'admin')
    ownerId = await userIdOf('owner@example.com')
    const [org] = await app.db.select().from(organization)
    organizationId = org?.id ?? ''
    serverId = await insertServer(app, organizationId)
  }, 180_000)

  afterAll(async () => {
    await app?.close()
  })

  describe('off', () => {
    it('is the default, without a settings row', async () => {
      const res = await call(app, owner, 'GET', '/api/community')
      expect(res.json()).toMatchObject({
        requireSecondFactor: false,
        viewOnly: false,
        mcpUrl: null,
      })
    })

    it('lets a member without a second factor write', async () => {
      expect((await write(admin)).statusCode).toBe(200)
    })

    it('signs a passkey account in with its password', async () => {
      const { email, userId } = await newAccount()
      await addPasskey(app, userId)
      const { res, cookie } = await signIn(app, email, TEST_PASSWORD)
      expect(res.statusCode).toBe(200)
      expect(res.json().passkeyRequired).toBeUndefined()
      expect(
        (await call(app, cookie, 'GET', '/api/community')).statusCode
      ).toBe(200)
    })

    it('tells the code step about a passkey and trusted devices', async () => {
      const { email, userId } = await newAccount()
      await enableTotp(app, userId, SECRET)
      expect((await passwordSignIn(email)).json()).toMatchObject({
        twoFactorRedirect: true,
        passkey: false,
        trustDevice: true,
      })
      await addPasskey(app, userId)
      expect((await passwordSignIn(email)).json().passkey).toBe(true)
    })

    it('still skips the code on a trusted device', async () => {
      const { email, userId } = await newAccount()
      await enableTotp(app, userId, SECRET)
      const first = await passwordSignIn(email)
      const verified = await app.inject({
        method: 'POST',
        url: '/api/auth/two-factor/verify-totp',
        headers: { cookie: cookieOf(first.headers['set-cookie']) },
        payload: { code: totpCode(SECRET), trustDevice: true },
      })
      const again = await passwordSignIn(
        email,
        cookieOf(verified.headers['set-cookie'])
      )
      expect(again.json().twoFactorRedirect).toBeUndefined()
      expect(again.json().user.email).toBe(email)
    })
  })

  describe('turning it on', () => {
    const turn = (cookie: string, on: boolean) => {
      return call(app, cookie, 'PATCH', '/api/community', {
        name: 'Not saved',
        requireSecondFactor: on,
      })
    }

    beforeEach(async () => {
      await require2fa(false)
    })

    it('refuses an owner without a second factor and saves nothing', async () => {
      const res = await turn(owner, true)
      expect(res.statusCode).toBe(409)
      expect(res.json().code).toBe('OWN_SECOND_FACTOR_MISSING')
      const community = await call(app, owner, 'GET', '/api/community')
      expect(community.json()).toMatchObject({
        name: 'Ormod',
        requireSecondFactor: false,
      })
    })

    it('refuses an admin', async () => {
      expect((await turn(admin, true)).statusCode).toBe(403)
    })

    it('lets an owner with a passkey turn it on and off, keeping the rest', async () => {
      const { email, userId } = await newAccount('owner')
      const { cookie } = await signIn(app, email, TEST_PASSWORD)
      await addPasskey(app, userId)
      await call(app, cookie, 'PATCH', '/api/community', { alertCount: 9 })
      const on = await call(app, cookie, 'PATCH', '/api/community', {
        requireSecondFactor: true,
      })
      expect(on.json()).toMatchObject({
        requireSecondFactor: true,
        viewOnly: false,
        mcpUrl: null,
        alertCount: 9,
      })
      // a change to another setting leaves it on
      const other = await call(app, cookie, 'PATCH', '/api/community', {
        alertCount: 4,
      })
      expect(other.json().requireSecondFactor).toBe(true)
      const off = await call(app, cookie, 'PATCH', '/api/community', {
        requireSecondFactor: false,
      })
      expect(off.json()).toMatchObject({
        requireSecondFactor: false,
        alertCount: 4,
      })
    })
  })

  describe('on, without a second factor', () => {
    beforeEach(async () => {
      await require2fa(true)
    })

    it('reads but does not write, owner included', async () => {
      for (const cookie of [owner, admin]) {
        const community = await call(app, cookie, 'GET', '/api/community')
        expect(community.json()).toMatchObject({
          requireSecondFactor: true,
          viewOnly: true,
        })
        expect(
          (await call(app, cookie, 'GET', '/api/servers')).statusCode
        ).toBe(200)
        const res = await write(cookie)
        expect(res.statusCode).toBe(403)
        expect(res.json().code).toBe('SECOND_FACTOR_REQUIRED')
      }
      for (const [method, url] of [
        ['PATCH', '/api/community'],
        ['POST', '/api/bans'],
        ['DELETE', `/api/servers/${serverId}`],
        ['PUT', `/api/members/${ownerId}/server-roles`],
      ] as const) {
        const res = await call(app, owner, method, url, {})
        expect(res.json().code, url).toBe('SECOND_FACTOR_REQUIRED')
      }
    })

    it('refuses a pending 2FA setup that was never confirmed', async () => {
      const { email } = await newAccount('admin')
      const { cookie } = await signIn(app, email, TEST_PASSWORD)
      const enabled = await call(
        app,
        cookie,
        'POST',
        '/api/auth/two-factor/enable',
        { password: TEST_PASSWORD }
      )
      expect(enabled.statusCode).toBe(200)
      expect((await write(cookie)).json().code).toBe('SECOND_FACTOR_REQUIRED')
    })

    it.each([
      'change-email',
      'organization/update',
      'organization/invite-member',
      'organization/cancel-invitation',
      'organization/remove-member',
      'organization/update-member-role',
      'oauth2/consent',
      'two-factor/disable',
      'some-future-endpoint',
      // written other ways
      'Change-Email',
      'change-email/',
      'change%2Demail',
      'organization%2Fupdate',
      'organization%2Fremove-member',
      '%6Frganization/remove-member',
      '/organization//remove-member',
      'sign-in/%2e%2e%2forganization/remove-member',
    ])('refuses /api/auth/%s', async (path) => {
      const res = await call(app, owner, 'POST', `/api/auth/${path}`, {})
      expect(res.statusCode).toBe(403)
      expect(res.json().code).toBe('SECOND_FACTOR_REQUIRED')
    })

    it.each([
      'get-session',
      'organization/list-members',
      'organization/list-invitations',
      'organization/get-active-member-role',
      'passkey/list-user-passkeys',
      'passkey/generate-register-options',
    ])('allows GET /api/auth/%s', async (path) => {
      const res = await call(app, owner, 'GET', `/api/auth/${path}`)
      expect(res.statusCode).toBe(200)
    })

    it('leaves the rest of the proxy to a visitor without a session', async () => {
      const res = await app.inject({
        method: 'POST',
        url: '/api/auth/change-email',
        payload: { newEmail: 'x@example.com' },
      })
      expect(res.statusCode).toBe(401)
    })

    it('opens up in the same session once 2FA is confirmed', async () => {
      const { email } = await newAccount('admin')
      const { cookie } = await signIn(app, email, TEST_PASSWORD)
      expect((await write(cookie)).statusCode).toBe(403)
      const enabled = await call(
        app,
        cookie,
        'POST',
        '/api/auth/two-factor/enable',
        { password: TEST_PASSWORD }
      )
      // base32 in the uri, the raw secret signs the code
      const { generateTOTP } = app.auth.api as unknown as {
        generateTOTP: (input: {
          body: { secret: string }
        }) => Promise<{ code: string }>
      }
      const encoded = new URL(enabled.json().totpURI).searchParams.get('secret')
      const { code } = await generateTOTP({
        body: { secret: fromBase32(encoded ?? '') },
      })
      const verified = await call(
        app,
        cookie,
        'POST',
        '/api/auth/two-factor/verify-totp',
        { code }
      )
      expect(verified.statusCode).toBe(200)
      // better-auth rotates the session cookie here, as the browser would see
      expect(
        (await write(cookieOf(verified.headers['set-cookie']))).statusCode
      ).toBe(200)
    })

    it('opens up in the same session once a passkey exists, and closes again', async () => {
      const { email, userId } = await newAccount('admin')
      const { cookie } = await signIn(app, email, TEST_PASSWORD)
      expect((await write(cookie)).statusCode).toBe(403)
      await addPasskey(app, userId)
      expect((await write(cookie)).statusCode).toBe(200)
      expect(
        (await call(app, cookie, 'GET', '/api/community')).json().viewOnly
      ).toBe(false)
      await app.db.delete(passkey).where(eq(passkey.userId, userId))
      expect((await write(cookie)).statusCode).toBe(403)
    })

    it('asks for a forced password change first', async () => {
      const email = 'forced@example.com'
      await createAccount(app, {
        email,
        password: TEST_PASSWORD,
        role: 'admin',
        mustChangePassword: true,
      })
      const { cookie } = await signIn(app, email, TEST_PASSWORD)
      expect((await write(cookie)).json().code).toBe('PASSWORD_CHANGE_REQUIRED')
      const changed = await call(
        app,
        cookie,
        'POST',
        '/api/auth/change-password',
        { currentPassword: TEST_PASSWORD, newPassword: 'another-password-1' }
      )
      expect(changed.statusCode).toBe(200)
      expect(
        (await write(cookieOf(changed.headers['set-cookie']))).json().code
      ).toBe('SECOND_FACTOR_REQUIRED')
    })

    it('lets a reset owner back in to enrol and write', async () => {
      const { email, userId } = await newAccount('owner')
      await addPasskey(app, userId)
      const reset = await resetOwnerPassword(app.auth, app.db, email)
      const { res, cookie } = await signIn(app, email, reset.password)
      expect(res.statusCode).toBe(200)
      expect(res.json().passkeyRequired).toBeUndefined()
      const changed = await call(
        app,
        cookie,
        'POST',
        '/api/auth/change-password',
        { currentPassword: reset.password, newPassword: TEST_PASSWORD }
      )
      expect(changed.statusCode).toBe(200)
      const next = cookieOf(changed.headers['set-cookie'])
      expect((await write(next)).json().code).toBe('SECOND_FACTOR_REQUIRED')
      await addPasskey(app, userId)
      expect((await write(next)).statusCode).toBe(200)
    })
  })

  describe('on, signing in', () => {
    beforeEach(async () => {
      await require2fa(true)
    })

    it('gives a passkey account no session for its password', async () => {
      const { email, userId } = await newAccount('admin')
      const key = await addPasskey(app, userId)
      const res = await passwordSignIn(email)
      expect(res.statusCode).toBe(200)
      expect(res.json()).toEqual({ passkeyRequired: true })

      expect(await sessionsOf(userId)).toHaveLength(0)
      const sent = [res.headers['set-cookie'] ?? []].flat().filter((line) => {
        return line.startsWith('ormod.session_token=')
      })
      // the browser keeps the last one, which clears the cookie
      expect(sent.at(-1)).toMatch(/^ormod\.session_token=;.*Max-Age=0/)
      for (const line of sent) {
        const token = decodeURIComponent(
          line.split(';')[0]?.split('=')[1] ?? ''
        ).split('.')[0]
        if (!token) continue
        expect(await app.redis.get(`better-auth:${token}`)).toBeNull()
        const me = await call(
          app,
          line.split(';')[0] ?? '',
          'GET',
          '/api/auth/get-session'
        )
        expect(me.json()).toBeNull()
      }

      const passkeySignIn = await signInWithPasskey(app, key)
      expect(passkeySignIn.res.statusCode).toBe(200)
      expect((await write(passkeySignIn.cookie)).statusCode).toBe(200)
    })

    it('answers a wrong password the same for every account', async () => {
      const { email, userId } = await newAccount()
      await addPasskey(app, userId)
      const { res } = await signIn(app, email, 'wrong-password')
      expect(res.statusCode).toBe(401)
      expect(res.json().passkeyRequired).toBeUndefined()
    })

    it('takes a forced account through the passkey to its password change', async () => {
      const { email, userId } = await newAccount('admin')
      const key = await addPasskey(app, userId)
      await app.db
        .update(user)
        .set({ mustChangePassword: true })
        .where(eq(user.id, userId))
      expect((await passwordSignIn(email)).json()).toEqual({
        passkeyRequired: true,
      })
      const { cookie } = await signInWithPasskey(app, key)
      expect((await write(cookie)).json().code).toBe('PASSWORD_CHANGE_REQUIRED')
      const changed = await call(
        app,
        cookie,
        'POST',
        '/api/auth/change-password',
        { currentPassword: TEST_PASSWORD, newPassword: 'another-password-1' }
      )
      expect(changed.statusCode).toBe(200)
      expect(
        (await write(cookieOf(changed.headers['set-cookie']))).statusCode
      ).toBe(200)
    })

    it('asks an account with both for the code', async () => {
      const { email, userId } = await newAccount()
      await enableTotp(app, userId, SECRET)
      await addPasskey(app, userId)
      const res = await passwordSignIn(email)
      expect(res.json()).toMatchObject({
        twoFactorRedirect: true,
        passkey: true,
        trustDevice: false,
      })
      expect(await sessionsOf(userId)).toHaveLength(0)
    })

    it('signs a member without a second factor in, view only', async () => {
      const cookie = await asMember(app, 'plain')
      const res = await call(app, cookie, 'GET', '/api/community')
      expect(res.json().viewOnly).toBe(true)
    })

    it('asks for the code on a device trusted before', async () => {
      const { email, userId } = await newAccount()
      await enableTotp(app, userId, SECRET)
      await require2fa(false)
      const first = await passwordSignIn(email)
      const verified = await app.inject({
        method: 'POST',
        url: '/api/auth/two-factor/verify-totp',
        headers: { cookie: cookieOf(first.headers['set-cookie']) },
        payload: { code: totpCode(SECRET), trustDevice: true },
      })
      const trusted = cookieOf(verified.headers['set-cookie'])
      expect(trusted).toContain('ormod.trust_device=')

      await require2fa(true)
      const again = await passwordSignIn(email, trusted)
      expect(again.json().twoFactorRedirect).toBe(true)
    })

    it.each([
      [
        'verify-totp',
        () => {
          return totpCode(SECRET)
        },
      ],
      [
        'verify-backup-code',
        () => {
          return BACKUP_CODES[0]
        },
      ],
    ])('does not honour trustDevice posted to %s', async (path, code) => {
      const { email, userId } = await newAccount()
      await enableTotp(app, userId, SECRET, BACKUP_CODES)
      const first = await passwordSignIn(email)
      const verified = await app.inject({
        method: 'POST',
        url: `/api/auth/two-factor/${path}`,
        headers: { cookie: cookieOf(first.headers['set-cookie']) },
        payload: { code: code(), trustDevice: true },
      })
      expect(verified.statusCode).toBe(200)
      const again = await passwordSignIn(
        email,
        cookieOf(verified.headers['set-cookie'])
      )
      expect(again.json().twoFactorRedirect).toBe(true)
    })
  })
})

describe('GET /api/members/second-factors', () => {
  let app: FastifyInstance

  beforeAll(async () => {
    const started = await startApp()
    app = started.app
  }, 180_000)

  afterAll(async () => {
    await app?.close()
  })

  it('lists what each member has and nothing more', async () => {
    const owner = await asUser(app, 'owner')
    const admin = await asUser(app, 'admin')
    const plain = await asMember(app, 'plain')
    const ids = new Map(
      (
        await app.db
          .select({ id: member.id, userId: user.id, email: user.email })
          .from(member)
          .innerJoin(user, eq(user.id, member.userId))
      ).map((row) => {
        return [row.email.split('@')[0] ?? '', row]
      })
    )
    const ownerId = ids.get('owner')?.userId ?? ''
    await enableTotp(app, ownerId, SECRET)
    await addPasskey(app, ownerId)
    // two on one account are still one row
    await addPasskey(app, ownerId)
    await addPasskey(app, ids.get('admin')?.userId ?? '')

    for (const cookie of [owner, admin]) {
      const res = await call(app, cookie, 'GET', '/api/members/second-factors')
      expect(res.statusCode).toBe(200)
      const { items } = res.json()
      expect(items).toHaveLength(3)
      expect(items).toEqual(
        expect.arrayContaining([
          { memberId: ids.get('owner')?.id, twoFactor: true, passkey: true },
          { memberId: ids.get('admin')?.id, twoFactor: false, passkey: true },
          { memberId: ids.get('plain')?.id, twoFactor: false, passkey: false },
        ])
      )
    }
    const refused = await call(app, plain, 'GET', '/api/members/second-factors')
    expect(refused.statusCode).toBe(403)
  })
})

const fromBase32 = (encoded: string): string => {
  const bits = [...encoded]
    .map((char) => {
      return 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'
        .indexOf(char)
        .toString(2)
        .padStart(5, '0')
    })
    .join('')
  return Buffer.from(
    (bits.match(/.{8}/g) ?? []).map((byte) => {
      return Number.parseInt(byte, 2)
    })
  ).toString()
}
