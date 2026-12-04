import { afterEach, describe, expect, it, vi } from 'vitest'
import { authBaseOptions, createAuth } from '../src/create-auth.js'

describe('auth config', () => {
  it('generates uuidv7 string ids', () => {
    const id = authBaseOptions.advanced.database.generateId()
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7/)
  })

  const auth = () => {
    return createAuth({
      db: {} as never,
      redisClient: {} as never,
      secret: 'x'.repeat(32),
      baseURL: 'http://localhost',
      trustedOrigins: [],
    })
  }

  it('leaves only member management and renaming routable', () => {
    const plugin = auth().options.plugins.find((p) => {
      return p.id === 'organization'
    })
    const disabled = new Set<string>(authBaseOptions.disabledPaths)
    const open = Object.values(plugin?.endpoints ?? {})
      .filter((e) => {
        const { metadata } = e.options as { metadata?: { SERVER_ONLY?: true } }
        return e.path && !metadata?.SERVER_ONLY
      })
      .map((e) => {
        return e.path
      })
      .filter((path) => {
        return !disabled.has(path)
      })
    expect(new Set(open)).toEqual(
      new Set([
        '/organization/update',
        '/organization/list-members',
        '/organization/update-member-role',
        '/organization/remove-member',
        '/organization/get-active-member-role',
      ])
    )
  })

  it('answers 404 on a disabled path through the handler', async () => {
    const res = await auth().handler(
      new Request('http://localhost/api/auth/organization/invite-member', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{}',
      })
    )
    expect(res.status).toBe(404)
  })

  describe('mode', () => {
    afterEach(() => {
      vi.unstubAllEnvs()
      vi.resetModules()
    })

    const load = async (nodeEnv: string | undefined) => {
      vi.stubEnv('NODE_ENV', nodeEnv)
      vi.resetModules()
      return (await import('../src/create-auth.js')).authBaseOptions
    }

    it('keeps secure cookies and rate limiting on outside development', async () => {
      for (const mode of ['production', 'test', undefined]) {
        const opts = await load(mode)
        expect(opts.advanced.useSecureCookies).toBe(true)
        expect(opts.rateLimit.enabled).toBe(true)
      }
    })

    it('turns them off in development', async () => {
      const opts = await load('development')
      expect(opts.advanced.useSecureCookies).toBe(false)
      expect(opts.rateLimit.enabled).toBe(false)
    })
  })
})
