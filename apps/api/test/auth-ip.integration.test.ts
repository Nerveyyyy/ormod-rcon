import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { asc, session } from '@ormod/database'
import {
  type Containers,
  createAccount,
  startApp,
} from './helpers/integration.js'

const RUN = process.env.RUN_DB_TESTS === '1'
const OWNER = 'owner@example.com'
const PASSWORD = 'owner-test-password'

describe.skipIf(!RUN)('client ip seen by better-auth', () => {
  let containers: Containers
  let app: FastifyInstance

  beforeAll(async () => {
    // better-auth only rate limits outside development, and reads this on import
    process.env.NODE_ENV = 'test'
    const started = await startApp({ NODE_ENV: 'test' })
    app = started.app
    containers = started.containers
  }, 180_000)

  afterAll(async () => {
    await app?.close()
    await containers?.stop()
  })

  const attempt = (remoteAddress: string, forwardedFor: string) => {
    return app.inject({
      method: 'POST',
      url: '/api/auth/sign-in/email',
      remoteAddress,
      headers: { 'x-forwarded-for': forwardedFor },
      payload: { email: 'nobody@example.com', password: 'wrong-password' },
    })
  }

  const hits = async (ip: string): Promise<number> => {
    const { secondaryStorage } = await app.auth.$context
    return Number(await secondaryStorage?.get(`${ip}|/sign-in/email`))
  }

  it('counts one client once however X-Forwarded-For is faked', async () => {
    await attempt('203.0.113.5', '198.51.100.1')
    await attempt('203.0.113.5', '198.51.100.2, 198.51.100.3')

    expect(await hits('203.0.113.5')).toBe(2)
    expect(await hits('198.51.100.1')).toBe(0)
    expect(await hits('198.51.100.2')).toBe(0)
  })

  it('ignores X-Forwarded-For from a private-range peer by default', async () => {
    await attempt('172.18.0.1', '198.51.100.9')

    expect(await hits('172.18.0.1')).toBe(1)
    expect(await hits('198.51.100.9')).toBe(0)
  })

  it('keeps different clients in different buckets', async () => {
    await attempt('203.0.113.6', '198.51.100.1')

    expect(await hits('203.0.113.6')).toBe(1)
    expect(await hits('203.0.113.5')).toBe(2)
  })
})

describe.skipIf(!RUN)('client ip behind a listed proxy', () => {
  let containers: Containers
  let app: FastifyInstance

  beforeAll(async () => {
    const started = await startApp({
      NODE_ENV: 'test',
      TRUSTED_PROXIES: '172.18.0.0/16',
    })
    app = started.app
    containers = started.containers
  }, 180_000)

  afterAll(async () => {
    await app?.close()
    await containers?.stop()
  })

  it('counts the forwarded client when TRUSTED_PROXIES lists the peer', async () => {
    await app.inject({
      method: 'POST',
      url: '/api/auth/sign-in/email',
      remoteAddress: '172.18.0.1',
      headers: { 'x-forwarded-for': '198.51.100.9' },
      payload: { email: 'nobody@example.com', password: 'wrong-password' },
    })
    const { secondaryStorage } = await app.auth.$context
    const hits = async (ip: string) => {
      return Number(await secondaryStorage?.get(`${ip}|/sign-in/email`))
    }

    expect(await hits('198.51.100.9')).toBe(1)
    expect(await hits('172.18.0.1')).toBe(0)
  })
})

describe.skipIf(!RUN)('client ip from CLIENT_IP_HEADER', () => {
  let containers: Containers
  let app: FastifyInstance

  beforeAll(async () => {
    const started = await startApp({
      NODE_ENV: 'test',
      CLIENT_IP_HEADER: 'cf-connecting-ip',
    })
    app = started.app
    containers = started.containers
    await createAccount(app, { email: OWNER, password: PASSWORD })
  }, 180_000)

  afterAll(async () => {
    await app?.close()
    await containers?.stop()
  })

  const signInFrom = async (
    remoteAddress: string,
    clientIp: string
  ): Promise<string | null | undefined> => {
    const res = await app.inject({
      method: 'POST',
      url: '/api/auth/sign-in/email',
      remoteAddress,
      headers: {
        'cf-connecting-ip': clientIp,
        'x-forwarded-for': '203.0.113.99',
      },
      payload: { email: OWNER, password: PASSWORD },
    })
    expect(res.statusCode).toBe(200)
    const rows = await app.db
      .select({ ipAddress: session.ipAddress })
      .from(session)
      .orderBy(asc(session.createdAt))
    return rows.at(-1)?.ipAddress
  }

  it('stores the header address when a trusted proxy sends it', async () => {
    expect(await signInFrom('127.0.0.1', '198.51.100.20')).toBe('198.51.100.20')
  })

  it('stores the peer address when anyone else sends it', async () => {
    expect(await signInFrom('203.0.113.9', '198.51.100.21')).toBe('203.0.113.9')
  })

  it('falls back to the forwarded address when the header is not one ip', async () => {
    expect(await signInFrom('127.0.0.1', '198.51.100.22, 198.51.100.23')).toBe(
      '203.0.113.99'
    )
  })
})
