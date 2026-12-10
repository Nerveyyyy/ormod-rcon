import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  cookieOf,
  createAccount,
  signIn,
  startApp,
} from '../helpers/integration.js'

const OWNER_PASSWORD = 'owner-test-password'
const NEW_PASSWORD = 'owner-changed-password'

describe('password change', () => {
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

  const me = (cookie: string) => {
    return app.inject({
      method: 'GET',
      url: '/api/auth/get-session',
      headers: { cookie },
    })
  }

  it('ends the other sessions even when the client does not ask', async () => {
    const a = await signIn(app, 'admin@ormod.local', OWNER_PASSWORD)
    const b = await signIn(app, 'admin@ormod.local', OWNER_PASSWORD)
    expect((await me(b.cookie)).statusCode).toBe(200)

    const changed = await app.inject({
      method: 'POST',
      url: '/api/auth/change-password',
      headers: { cookie: a.cookie },
      payload: { currentPassword: OWNER_PASSWORD, newPassword: NEW_PASSWORD },
    })
    expect(changed.statusCode).toBe(200)

    expect((await me(b.cookie)).json()).toBeNull()
    const current = cookieOf(changed.headers['set-cookie'])
    expect(current).not.toBe('')
    expect(current).not.toBe(a.cookie)
    expect((await me(a.cookie)).json()).toBeNull()
    const own = await me(current)
    expect(own.statusCode).toBe(200)
    expect(own.json().user.mustChangePassword).toBe(false)

    const old = await signIn(app, 'admin@ormod.local', OWNER_PASSWORD)
    expect(old.res.statusCode).toBeGreaterThanOrEqual(400)
    const fresh = await signIn(app, 'admin@ormod.local', NEW_PASSWORD)
    expect(fresh.res.statusCode).toBe(200)

    const servers = await app.inject({
      url: '/api/servers',
      headers: { cookie: current },
    })
    expect(servers.statusCode).toBe(200)
  })

  it('refuses a new password equal to the current one', async () => {
    await createAccount(app, {
      email: 'forced@ormod.local',
      password: OWNER_PASSWORD,
      role: 'member',
      mustChangePassword: true,
    })
    const { cookie } = await signIn(app, 'forced@ormod.local', OWNER_PASSWORD)
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/change-password',
      headers: { cookie },
      payload: {
        currentPassword: OWNER_PASSWORD,
        newPassword: OWNER_PASSWORD,
      },
    })
    expect(res.statusCode).toBe(400)
    expect(res.json().code).toBe('PASSWORD_UNCHANGED')
    const session = await me(cookie)
    expect(session.json().user.mustChangePassword).toBe(true)
  })
})
