import { randomUUIDv7 } from 'node:crypto'
import {
  eq,
  member as memberTable,
  organization,
  server,
} from '@ormod/database'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  createAccount,
  signIn as signInAs,
  startApp,
} from '../helpers/integration.js'
import { stubFactory } from '../helpers/stub-rcon.js'

const PASSWORD = 'server-test-password'

describe('servers endpoints', () => {
  let app: FastifyInstance
  let owner = ''
  let admin = ''
  let member = ''
  let counter = 0
  const created: string[] = []

  const asUser = async (role: string) => {
    const email = `${role}@example.com`
    await createAccount(app, { email, password: PASSWORD, role })
    const { res, cookie } = await signInAs(app, email, PASSWORD)
    expect(res.statusCode).toBe(200)
    return cookie
  }

  const call = (
    cookie: string,
    method: 'GET' | 'POST' | 'PATCH' | 'DELETE',
    url: string,
    payload?: Record<string, unknown>
  ) => {
    return app.inject({ method, url, headers: { cookie }, payload })
  }

  const body = (overrides: Record<string, unknown> = {}) => {
    counter += 1
    return {
      name: `Server ${counter}`,
      host: `host${counter}.example.com`,
      port: 27_015,
      password: 'rcon-secret',
      ...overrides,
    }
  }

  const add = async (overrides: Record<string, unknown> = {}) => {
    const res = await call(owner, 'POST', '/api/servers', body(overrides))
    expect(res.statusCode).toBe(201)
    const json = res.json()
    created.push(json.id)
    return json as { id: string; name: string; host: string; port: number }
  }

  const listAll = async (query: string) => {
    const items: { id: string; name: string }[] = []
    let cursor = ''
    for (let guard = 0; guard < 50; guard += 1) {
      const res = await call(
        owner,
        'GET',
        `/api/servers?${query}${cursor ? `&cursor=${cursor}` : ''}`
      )
      expect(res.statusCode).toBe(200)
      const json = res.json()
      items.push(...json.items)
      if (!json.nextCursor) return items
      cursor = json.nextCursor
    }
    throw new Error('cursor never ended')
  }

  const clear = async () => {
    await app.db.delete(server)
  }

  beforeAll(async () => {
    app = (await startApp({}, { createRcon: stubFactory().createRcon })).app
    owner = await asUser('owner')
    admin = await asUser('admin')
    member = await asUser('member')
  })

  afterAll(async () => {
    await app.close()
  })

  describe('crud', () => {
    it('round trips', async () => {
      const res = await call(owner, 'POST', '/api/servers', {
        name: '  Main  ',
        host: ' main.example.com ',
        port: 27_015,
        password: 'pw',
      })
      expect(res.statusCode).toBe(201)
      const made = res.json()
      expect(made).toMatchObject({
        name: 'Main',
        host: 'main.example.com',
        port: 27_015,
        secure: false,
      })
      expect(Date.parse(made.createdAt)).not.toBeNaN()
      expect(new Date(made.createdAt).toISOString()).toBe(made.createdAt)

      const got = await call(owner, 'GET', `/api/servers/${made.id}`)
      expect(got.statusCode).toBe(200)
      expect(got.json()).toEqual(made)

      const list = await call(owner, 'GET', '/api/servers')
      expect(
        list.json().items.map((item: { id: string }) => {
          return item.id
        })
      ).toContain(made.id)

      await new Promise((resolve) => {
        return setTimeout(resolve, 20)
      })
      const patched = await call(owner, 'PATCH', `/api/servers/${made.id}`, {
        name: 'Renamed',
        secure: true,
      })
      expect(patched.statusCode).toBe(200)
      expect(patched.json()).toMatchObject({
        id: made.id,
        name: 'Renamed',
        host: 'main.example.com',
        secure: true,
        createdAt: made.createdAt,
      })
      expect(Date.parse(patched.json().updatedAt)).toBeGreaterThan(
        Date.parse(made.updatedAt)
      )

      const removed = await call(owner, 'DELETE', `/api/servers/${made.id}`)
      expect(removed.statusCode).toBe(204)
      expect(removed.body).toBe('')
      const gone = await call(owner, 'GET', `/api/servers/${made.id}`)
      expect(gone.statusCode).toBe(404)
      expect(gone.json().code).toBe('SERVER_NOT_FOUND')
    })
  })

  describe('roles', () => {
    it('lets a member read and refuses writes', async () => {
      const made = await add()
      expect((await call(member, 'GET', '/api/servers')).statusCode).toBe(200)
      expect(
        (await call(member, 'GET', `/api/servers/${made.id}`)).statusCode
      ).toBe(200)
      expect(
        (await call(member, 'POST', '/api/servers', body())).statusCode
      ).toBe(403)
      expect(
        (await call(member, 'PATCH', `/api/servers/${made.id}`, { name: 'x' }))
          .statusCode
      ).toBe(403)
      expect(
        (await call(member, 'DELETE', `/api/servers/${made.id}`)).statusCode
      ).toBe(403)
    })

    it('lets an admin update but not create or delete', async () => {
      const made = await add()
      expect((await call(admin, 'GET', '/api/servers')).statusCode).toBe(200)
      expect(
        (await call(admin, 'POST', '/api/servers', body())).statusCode
      ).toBe(403)
      expect(
        (
          await call(admin, 'PATCH', `/api/servers/${made.id}`, {
            name: 'by admin',
          })
        ).statusCode
      ).toBe(200)
      expect(
        (await call(admin, 'DELETE', `/api/servers/${made.id}`)).statusCode
      ).toBe(403)
    })

    it('applies a role change to the next request', async () => {
      const made = await add()
      const email = 'demoted@example.com'
      const userId = await createAccount(app, {
        email,
        password: PASSWORD,
        role: 'admin',
      })
      const { cookie } = await signInAs(app, email, PASSWORD)
      const patch = () => {
        return call(cookie, 'PATCH', `/api/servers/${made.id}`, { name: 'x' })
      }
      expect((await patch()).statusCode).toBe(200)

      await app.db
        .update(memberTable)
        .set({ role: 'member' })
        .where(eq(memberTable.userId, userId))
      expect((await patch()).statusCode).toBe(403)
    })

    it('lets an owner do everything', async () => {
      const made = await add()
      expect(
        (await call(owner, 'DELETE', `/api/servers/${made.id}`)).statusCode
      ).toBe(204)
    })
  })

  describe('password', () => {
    it('never appears in a response and decrypts with the server id', async () => {
      const res = await call(
        owner,
        'POST',
        '/api/servers',
        body({ password: 'plain-text-secret' })
      )
      const made = res.json()
      const responses = [
        res,
        await call(owner, 'GET', `/api/servers/${made.id}`),
        await call(owner, 'GET', '/api/servers'),
        await call(owner, 'PATCH', `/api/servers/${made.id}`, {
          password: 'plain-text-secret',
        }),
      ]
      const [row] = await app.db
        .select({ password: server.password })
        .from(server)
        .where(eq(server.id, made.id))
      for (const response of responses) {
        expect(response.body).not.toContain('plain-text-secret')
        expect(response.body).not.toContain('password')
        expect(response.body).not.toContain(row?.password ?? 'missing')
      }
      expect(row?.password).not.toBe('plain-text-secret')
      expect(app.encrypter.decrypt(row?.password ?? '', made.id)).toBe(
        'plain-text-secret'
      )
      expect(() => {
        return app.encrypter.decrypt(row?.password ?? '', randomUUIDv7())
      }).toThrow()
    })

    it('is re-encrypted by a patch and kept when omitted', async () => {
      const made = await add({ password: 'first' })
      const read = async () => {
        const [row] = await app.db
          .select({ password: server.password })
          .from(server)
          .where(eq(server.id, made.id))
        return app.encrypter.decrypt(row?.password ?? '', made.id)
      }
      await call(owner, 'PATCH', `/api/servers/${made.id}`, { name: 'same pw' })
      expect(await read()).toBe('first')
      await call(owner, 'PATCH', `/api/servers/${made.id}`, {
        password: 'second',
      })
      expect(await read()).toBe('second')
    })
  })

  describe('patch', () => {
    it('returns the server unchanged for an empty body', async () => {
      const made = await add()
      const res = await call(owner, 'PATCH', `/api/servers/${made.id}`, {})
      expect(res.statusCode).toBe(200)
      expect(res.json()).toMatchObject(made)
      const unknown = await call(owner, 'PATCH', '/api/servers/nope', {})
      expect(unknown.statusCode).toBe(404)
    })
  })

  describe('duplicates', () => {
    it('gives 409 on create and update', async () => {
      const first = await add({ host: 'dup.example.com', port: 1000 })
      const dup = await call(
        owner,
        'POST',
        '/api/servers',
        body({ host: 'dup.example.com', port: 1000 })
      )
      expect(dup.statusCode).toBe(409)
      expect(dup.json().code).toBe('SERVER_EXISTS')

      const other = await add({ host: 'dup.example.com', port: 1001 })
      const clash = await call(owner, 'PATCH', `/api/servers/${other.id}`, {
        port: 1000,
      })
      expect(clash.statusCode).toBe(409)
      expect(clash.json().code).toBe('SERVER_EXISTS')
      expect(first.id).not.toBe(other.id)
    })

    it('stores hosts lowercase, so case does not make a new server', async () => {
      const created = await add({ host: 'Case.Example.COM', port: 1002 })
      expect(created.host).toBe('case.example.com')

      const dup = await call(
        owner,
        'POST',
        '/api/servers',
        body({ host: 'CASE.example.com', port: 1002 })
      )
      expect(dup.statusCode).toBe(409)
      expect(dup.json().code).toBe('SERVER_EXISTS')
    })
  })

  describe('other organizations', () => {
    const otherOrg = 'other-org'
    const foreignId = randomUUIDv7()

    beforeAll(async () => {
      await app.db.insert(organization).values({
        id: otherOrg,
        name: 'Other',
        slug: 'other',
        createdAt: new Date(),
      })
      await app.db.insert(server).values({
        id: foreignId,
        organizationId: otherOrg,
        name: 'Foreign',
        host: 'dup.example.com',
        port: 1000,
        password: 'x',
      })
    })

    it('allows the same host and port', async () => {
      const res = await call(
        owner,
        'POST',
        '/api/servers',
        body({ host: 'shared.example.com', port: 2000 })
      )
      expect(res.statusCode).toBe(201)
      await app.db.insert(server).values({
        id: randomUUIDv7(),
        organizationId: otherOrg,
        name: 'Twin',
        host: 'shared.example.com',
        port: 2000,
        password: 'x',
      })
    })

    it('hides them as not found', async () => {
      for (const [method, payload] of [
        ['GET', undefined],
        ['PATCH', { name: 'x' }],
        ['DELETE', undefined],
      ] as const) {
        const res = await call(
          owner,
          method,
          `/api/servers/${foreignId}`,
          payload
        )
        expect(res.statusCode).toBe(404)
        expect(res.json().code).toBe('SERVER_NOT_FOUND')
      }
      const list = await listAll('limit=100')
      expect(
        list.map((item) => {
          return item.id
        })
      ).not.toContain(foreignId)
      const [row] = await app.db
        .select({ name: server.name })
        .from(server)
        .where(eq(server.id, foreignId))
      expect(row?.name).toBe('Foreign')
    })

    it.each(['GET', 'PATCH', 'DELETE'] as const)(
      'rejects a NUL in the id on %s',
      async (method) => {
        const res = await call(
          owner,
          method,
          '/api/servers/a%00b',
          method === 'PATCH' ? { name: 'x' } : undefined
        )
        expect(res.statusCode).toBe(400)
      }
    )

    it('gives 404 for an unknown id', async () => {
      const res = await call(owner, 'GET', `/api/servers/${randomUUIDv7()}`)
      expect(res.statusCode).toBe(404)
      expect(res.json().code).toBe('SERVER_NOT_FOUND')
    })
  })

  describe('validation', () => {
    const bad: [string, Record<string, unknown>][] = [
      ['port 0', { port: 0 }],
      ['port 70000', { port: 70_000 }],
      ['port 1.5', { port: 1.5 }],
      ['empty name', { name: '' }],
      ['whitespace name', { name: '   ' }],
      ['missing password', { password: undefined }],
      ['long password', { password: 'x'.repeat(257) }],
      ['NUL in name', { name: 'a\0b' }],
    ]
    it.each(bad)('rejects %s', async (_label, overrides) => {
      const res = await call(owner, 'POST', '/api/servers', body(overrides))
      expect(res.statusCode).toBe(400)
    })

    it.each([
      ['limit=0'],
      ['limit=101'],
      ['sort=password'],
      ['q=a%00b'],
      ['order=sideways'],
    ])('rejects list query %s', async (query) => {
      const res = await call(owner, 'GET', `/api/servers?${query}`)
      expect(res.statusCode).toBe(400)
    })
  })

  describe('listing', () => {
    beforeAll(async () => {
      await clear()
    })

    it('walks every page through http', async () => {
      const ids: string[] = []
      for (let index = 0; index < 5; index += 1) {
        ids.push((await add({ name: 'same', port: 3000 + index })).id)
      }
      const walked = await listAll('limit=2')
      expect(
        walked
          .map((item) => {
            return item.id
          })
          .sort()
      ).toEqual([...ids].sort())
      const first = await call(owner, 'GET', '/api/servers?limit=2')
      expect(first.json().items).toHaveLength(2)
      expect(first.json().nextCursor).toEqual(expect.any(String))
    })

    it('filters on q without regard to case, on name and host', async () => {
      await clear()
      const byName = await add({ name: 'Alpha Base', host: 'one.example.com' })
      const byHost = await add({ name: 'Other', host: 'ALPHA.example.com' })
      await add({ name: 'Beta', host: 'two.example.com' })
      const found = await listAll('q=alpha')
      expect(
        found
          .map((item) => {
            return item.id
          })
          .sort()
      ).toEqual([byName.id, byHost.id].sort())
      expect(await listAll('q=%20%20')).toHaveLength(3)
    })

    it('matches %, _ and backslash literally in q', async () => {
      await clear()
      const percent = await add({ name: '100% pure' })
      const underscore = await add({ name: 'snake_case' })
      const backslash = await add({ name: 'back\\slash' })
      await add({ name: '100 plain' })
      await add({ name: 'snakeXcase' })
      await add({ name: 'backXslash' })
      expect(
        (await listAll(`q=${encodeURIComponent('%')}`)).map((i) => {
          return i.id
        })
      ).toEqual([percent.id])
      expect(
        (await listAll(`q=${encodeURIComponent('_')}`)).map((i) => {
          return i.id
        })
      ).toEqual([underscore.id])
      expect(
        (await listAll(`q=${encodeURIComponent('\\')}`)).map((i) => {
          return i.id
        })
      ).toEqual([backslash.id])
      expect(await listAll(`q=${encodeURIComponent('100%')}`)).toHaveLength(1)
    })

    it('filters on secure', async () => {
      await clear()
      const on = await add({ secure: true })
      const off = await add({ secure: false })
      expect(
        (await listAll('secure=true')).map((i) => {
          return i.id
        })
      ).toEqual([on.id])
      expect(
        (await listAll('secure=false')).map((i) => {
          return i.id
        })
      ).toEqual([off.id])
      expect(await listAll('')).toHaveLength(2)
    })

    it('rejects bad cursors', async () => {
      await add()
      await add()
      const res = await call(owner, 'GET', '/api/servers?cursor=garbage')
      expect(res.statusCode).toBe(400)
      expect(res.json().code).toBe('INVALID_CURSOR')

      const page = await call(owner, 'GET', '/api/servers?limit=1&sort=name')
      const { nextCursor } = page.json()
      expect(nextCursor).toEqual(expect.any(String))
      const mismatched = await call(
        owner,
        'GET',
        `/api/servers?sort=host&cursor=${nextCursor}`
      )
      expect(mismatched.statusCode).toBe(400)
      expect(mismatched.json().code).toBe('INVALID_CURSOR')
    })
  })
})
