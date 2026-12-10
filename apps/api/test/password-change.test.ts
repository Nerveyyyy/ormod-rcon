import { request as httpRequest } from 'node:http'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { buildApi } from './helpers/build-api.js'
import { forwarded } from './helpers/fake-auth.js'

vi.mock('@ormod/database', async (importOriginal) => {
  const { fakeDatabase } = await import('./helpers/fake-database.js')
  return fakeDatabase(await importOriginal())
})
vi.mock('@ormod/redis', () => import('./helpers/fake-redis.js'))

vi.mock('@ormod/auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@ormod/auth')>()
  const { fakeAuth } = await import('./helpers/fake-auth.js')
  return {
    ...actual,
    createAuth: () => fakeAuth(),
    findMembership: async () => {
      return { organizationId: 'org', role: 'owner' }
    },
  }
})

let app: FastifyInstance

beforeAll(async () => {
  app = await buildApi({
    extra: (a) => {
      a.get('/api/plain', async () => ({ ok: true }))
      a.get(
        '/api/pending',
        { config: { allowPasswordChange: true } },
        async () => ({ ok: true })
      )
    },
  })
})

afterAll(async () => {
  await app.close()
})

const call = (url: string, user?: string, method: 'GET' | 'POST' = 'GET') => {
  return app.inject({
    method,
    url,
    headers: user ? { cookie: user } : {},
  })
}

// app.inject resolves dot segments, so send the raw target
const ORIGIN = 'https://rcon.example.com'

const rawStatus = async (path: string, cookie: string): Promise<number> => {
  const address = app.server.listening
    ? `http://127.0.0.1:${(app.server.address() as { port: number }).port}`
    : await app.listen({ host: '127.0.0.1', port: 0 })
  const { port } = new URL(address)
  return new Promise<number>((resolve, reject) => {
    const req = httpRequest(
      {
        host: '127.0.0.1',
        port,
        path,
        method: 'POST',
        headers: { cookie, origin: ORIGIN },
      },
      (res) => {
        res.resume()
        resolve(res.statusCode ?? 0)
      }
    )
    req.on('error', reject)
    req.end()
  })
}

describe('forced password change', () => {
  it('blocks app routes with PASSWORD_CHANGE_REQUIRED', async () => {
    for (const url of ['/api/plain']) {
      const res = await call(url, 'forced')
      expect(res.statusCode, url).toBe(403)
      expect(res.json().code).toBe('PASSWORD_CHANGE_REQUIRED')
    }
  })

  it('blocks better-auth endpoints outside the allowlist', async () => {
    forwarded.length = 0
    for (const url of [
      '/api/auth/update-user',
      '/api/auth/organization/list',
      '/api/auth/passkey/generate-register-options',
    ]) {
      const res = await call(url, 'forced', 'POST')
      expect(res.statusCode).toBe(403)
      expect(res.json().code).toBe('PASSWORD_CHANGE_REQUIRED')
    }
    expect(forwarded).toEqual([])
  })

  it('lets the change-password screen work', async () => {
    forwarded.length = 0
    expect((await call('/api/pending', 'forced')).statusCode).toBe(200)
    for (const url of [
      '/api/auth/get-session',
      '/api/auth/change-password',
      '/api/auth/sign-out',
      '/api/auth/sign-in/email',
      '/api/auth/two-factor/verify-totp',
    ]) {
      expect((await call(url, 'forced', 'POST')).statusCode).toBe(200)
    }
    expect(forwarded).toHaveLength(5)
  })

  it('leaves users without the flag alone', async () => {
    expect(
      (await call('/api/auth/update-user', 'normal', 'POST')).statusCode
    ).toBe(200)
  })

  it('answers a plain 500 on better-auth endpoints when the store fails', async () => {
    const res = await call('/api/auth/update-user', 'broken', 'POST')
    expect(res.statusCode).toBe(500)
    expect(res.json().code).toBeUndefined()
  })

  it('checks the normalised path, so dot segments cannot dodge the block', async () => {
    for (const path of [
      '/api/auth/sign-in/../update-user',
      '/api/auth/sign-in/%2e%2e/update-user',
      '/api/auth/sign-in/%2e%2e%2fupdate-user',
    ]) {
      expect(await rawStatus(path, 'forced'), path).toBe(403)
    }
  })
})
