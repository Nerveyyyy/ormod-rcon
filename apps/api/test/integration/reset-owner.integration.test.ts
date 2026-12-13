import { randomBytes } from 'node:crypto'
import { resetOwnerPassword } from '@ormod/auth'
import { eq, member, passkey, twoFactor, user } from '@ormod/database'
import { symmetricEncrypt } from 'better-auth/crypto'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  createAccount,
  signIn,
  startApp,
  TEST_PASSWORD,
} from '../helpers/integration.js'

describe('resetOwnerPassword', () => {
  let app: FastifyInstance

  const addUser = async (email: string, role: string) => {
    return createAccount(app, { email, password: TEST_PASSWORD, role })
  }

  beforeAll(async () => {
    const started = await startApp()
    app = started.app
    await addUser('admin@ormod.local', 'owner')
  }, 180_000)

  afterAll(async () => {
    await app?.close()
  })

  it('replaces the password, clears 2FA and passkeys and ends sessions', async () => {
    const ownerId = await addUser('second-owner@example.com', 'owner')
    const { cookie } = await signIn(
      app,
      'second-owner@example.com',
      TEST_PASSWORD
    )
    const key = (await app.auth.$context).secretConfig as Parameters<
      typeof symmetricEncrypt
    >[0]['key']
    await app.db.insert(twoFactor).values({
      id: randomBytes(8).toString('hex'),
      userId: ownerId,
      secret: await symmetricEncrypt({ key, data: 'totp-secret' }),
      backupCodes: await symmetricEncrypt({ key, data: '[]' }),
      verified: true,
    })
    await app.db.insert(passkey).values({
      id: randomBytes(8).toString('hex'),
      userId: ownerId,
      publicKey: 'public-key',
      credentialID: randomBytes(8).toString('hex'),
      counter: 0,
      deviceType: 'singleDevice',
      backedUp: false,
    })
    await app.db
      .update(user)
      .set({ twoFactorEnabled: true })
      .where(eq(user.id, ownerId))

    const before = await app.inject({
      url: '/api/auth/get-session',
      headers: { cookie },
    })
    expect(before.json().user).toBeTruthy()

    const reset = await resetOwnerPassword(
      app.auth,
      app.db,
      'Second-Owner@Example.com'
    )
    expect(reset.email).toBe('second-owner@example.com')

    const after = await app.inject({
      url: '/api/auth/get-session',
      headers: { cookie },
    })
    expect(after.json()).toBeNull()
    expect(
      (await signIn(app, reset.email, TEST_PASSWORD)).res.statusCode
    ).not.toBe(200)

    const fresh = await signIn(app, reset.email, reset.password)
    expect(fresh.res.statusCode).toBe(200)
    expect(fresh.res.json().twoFactorRedirect).toBeUndefined()
    const me = await app.inject({
      url: '/api/auth/get-session',
      headers: { cookie: fresh.cookie },
    })
    expect(me.json().user.mustChangePassword).toBe(true)

    const rows = await app.db
      .select()
      .from(twoFactor)
      .where(eq(twoFactor.userId, ownerId))
    expect(rows).toHaveLength(0)
    const passkeys = await app.db
      .select()
      .from(passkey)
      .where(eq(passkey.userId, ownerId))
    expect(passkeys).toHaveLength(0)
  })

  it('keeps the old password when the sessions cannot be ended', async () => {
    await addUser('third-owner@example.com', 'owner')
    const ctx = await app.auth.$context
    const storeDown = {
      ...app.auth,
      $context: Promise.resolve({
        ...ctx,
        internalAdapter: {
          ...ctx.internalAdapter,
          deleteUserSessions: async () => {
            throw new Error('redis down')
          },
        },
      }),
    } as typeof app.auth

    await expect(
      resetOwnerPassword(storeDown, app.db, 'third-owner@example.com')
    ).rejects.toThrow('redis down')
    const { res } = await signIn(app, 'third-owner@example.com', TEST_PASSWORD)
    expect(res.statusCode).toBe(200)
  })

  it('keeps the old password when the database work fails', async () => {
    await addUser('fourth-owner@example.com', 'owner')
    const failing = Object.create(app.db) as typeof app.db
    failing.transaction = (async (
      run: Parameters<typeof app.db.transaction>[0]
    ) => {
      return app.db.transaction(async (tx) => {
        await run(tx)
        throw new Error('db down')
      })
    }) as typeof app.db.transaction

    await expect(
      resetOwnerPassword(app.auth, failing, 'fourth-owner@example.com')
    ).rejects.toThrow('db down')
    const { res } = await signIn(app, 'fourth-owner@example.com', TEST_PASSWORD)
    expect(res.statusCode).toBe(200)
  })

  it('needs an email when several owners exist', async () => {
    const error = await resetOwnerPassword(app.auth, app.db).catch((e) => {
      return e as Error
    })
    expect(error).toBeInstanceOf(Error)
    expect((error as Error).message).toContain('admin@ormod.local')
    expect((error as Error).message).toContain('second-owner@example.com')
  })

  it('refuses an email that is not a member', async () => {
    await expect(
      resetOwnerPassword(app.auth, app.db, 'nobody@example.com')
    ).rejects.toThrow('not a member')
  })

  it('promotes a member when no owner is left', async () => {
    const memberId = await addUser('plain@example.com', 'member')
    // what two owners demoting each other at once can leave behind
    await app.db
      .update(member)
      .set({ role: 'admin' })
      .where(eq(member.role, 'owner'))

    await expect(resetOwnerPassword(app.auth, app.db)).rejects.toThrow(
      'no owner exists'
    )

    const reset = await resetOwnerPassword(
      app.auth,
      app.db,
      'plain@example.com'
    )
    const [row] = await app.db
      .select({ role: member.role })
      .from(member)
      .where(eq(member.userId, memberId))
    expect(row?.role).toBe('owner')
    const { res } = await signIn(app, reset.email, reset.password)
    expect(res.statusCode).toBe(200)
  })
})
