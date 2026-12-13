import { describe, expect, it } from 'vitest'
import type { CreateAuthOptions } from '../src/create-auth.js'
import { authBaseOptions, createAuth } from '../src/create-auth.js'

describe('auth config', () => {
  it('generates uuidv7 string ids', () => {
    const id = authBaseOptions.advanced.database.generateId()
    expect(id).toMatch(/^[0-9a-f]{8}-[0-9a-f]{4}-7/)
  })

  const auth = (extra: Partial<CreateAuthOptions> = {}) => {
    return createAuth({
      db: {} as never,
      redisClient: {} as never,
      secret: 'x'.repeat(32),
      baseURL: 'http://localhost',
      trustedOrigins: [],
      ...extra,
    })
  }

  it('leaves member management, invitations and renaming routable', () => {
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
        '/organization/invite-member',
        '/organization/cancel-invitation',
        '/organization/list-invitations',
      ])
    )
  })

  it('answers 404 on a disabled path through the handler', async () => {
    const res = await auth().handler(
      new Request('http://localhost/api/auth/organization/accept-invitation', {
        method: 'POST',
        headers: { 'content-type': 'application/json' },
        body: '{}',
      })
    )
    expect(res.status).toBe(404)
  })

  describe('mode', () => {
    it('keeps secure cookies and rate limiting on unless told otherwise', () => {
      const { options } = auth()
      expect(options.advanced.useSecureCookies).toBe(true)
      expect(options.rateLimit.enabled).toBe(true)
    })

    it('turns them off with secure false', () => {
      const { options } = auth({ secure: false })
      expect(options.advanced.useSecureCookies).toBe(false)
      expect(options.rateLimit.enabled).toBe(false)
    })
  })
})
