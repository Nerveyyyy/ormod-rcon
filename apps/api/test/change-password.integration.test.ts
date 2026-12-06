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
const NEW_PASSWORD = 'owner-changed-password'

describe.skipIf(!RUN)('password change', () => {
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
    const current = cookieOf(changed.headers['set-cookie']) || a.cookie
    const own = await me(current)
    expect(own.statusCode).toBe(200)
    expect(own.json().user.mustChangePassword).toBe(false)
  })
})
