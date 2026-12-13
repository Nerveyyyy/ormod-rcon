import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { buildApi } from '../helpers/build-api.js'

vi.mock('@ormod/auth', async (importOriginal) => {
  const actual = await importOriginal<typeof import('@ormod/auth')>()
  const { fakeAuth } = await import('../helpers/fake-auth.js')
  return {
    ...actual,
    createAuth: () => {
      return fakeAuth()
    },
    findMembership: async (_db: unknown, userId: string) => {
      return userId === 'member' || userId === 'admin'
        ? { organizationId: 'org', role: userId }
        : null
    },
    findGrants: async () => {
      return []
    },
  }
})

let app: FastifyInstance

beforeAll(async () => {
  app = await buildApi({
    extra: (a) => {
      a.get('/api/plain', async () => {
        return { ok: true }
      })
      a.get('/api/open', { config: { public: true } }, async () => {
        return { ok: 1 }
      })
      a.get(
        '/api/pending',
        { config: { allowPasswordChange: true } },
        async () => {
          return { ok: 2 }
        }
      )
      a.get(
        '/api/restricted',
        { config: { permissions: { member: ['update'] } } },
        async (request) => {
          return {
            organizationId: request.organizationId,
          }
        }
      )
    },
  })
})

afterAll(async () => {
  await app.close()
})

const call = (url: string, user?: string) => {
  return app.inject({ url, headers: user ? { cookie: user } : {} })
}

describe('request pipeline', () => {
  it('needs a session on a route with no config', async () => {
    expect((await call('/api/plain')).statusCode).toBe(401)
    expect((await call('/api/plain', 'someone')).statusCode).toBe(200)
  })

  it('skips public routes', async () => {
    expect((await call('/api/open')).statusCode).toBe(200)
  })

  it('blocks a pending password change unless the route allows it', async () => {
    const blocked = await call('/api/plain', 'forced')
    expect(blocked.statusCode).toBe(403)
    expect(blocked.json().code).toBe('PASSWORD_CHANGE_REQUIRED')
    expect((await call('/api/pending', 'forced')).statusCode).toBe(200)
  })

  it('checks permissions against the member role', async () => {
    expect((await call('/api/restricted', 'member')).statusCode).toBe(403)
    expect((await call('/api/restricted', 'someone')).statusCode).toBe(403)
    const ok = await call('/api/restricted', 'admin')
    expect(ok.statusCode).toBe(200)
    expect(ok.json()).toEqual({ organizationId: 'org' })
  })

  it('answers a plain 500 when the session store fails', async () => {
    const res = await call('/api/plain', 'broken')
    expect(res.statusCode).toBe(500)
    expect(res.json().code).toBeUndefined()
  })

  it('does not let encoded paths reach a gated route', async () => {
    for (const url of [
      '/%61pi/plain',
      '/api/%70lain',
      '/api/plain/..%2fplain',
    ]) {
      expect([401, 404], url).toContain((await call(url)).statusCode)
    }
  })
})

describe('GET /api/docs', () => {
  it('needs a session, assets included', async () => {
    for (const url of [
      '/api/docs',
      '/api/docs/json',
      '/api/docs/static/swagger-ui.css',
    ]) {
      expect((await call(url)).statusCode, url).toBe(401)
      expect((await call(url, 'someone')).statusCode, url).toBe(200)
    }
  })

  it('allows the swagger-ui inline style hash without unsafe-inline', async () => {
    const csp = String(
      (await call('/api/docs', 'someone')).headers['content-security-policy']
    )
    const styleSrc = csp
      .split(';')
      .map((directive) => {
        return directive.trim()
      })
      .find((directive) => {
        return directive.startsWith('style-src ')
      })
    expect(styleSrc).toContain(
      "'sha256-RL3ie0nH+Lzz2YNqQN83mnU0J1ot4QL7b99vMdIX99w='"
    )
    expect(csp).not.toContain('unsafe-inline')
  })

  it('lists the routes with their schemas', async () => {
    const spec = (await call('/api/docs/json', 'someone')).json()
    expect(Object.keys(spec.paths)).toContain('/api/plain')
  })
})
