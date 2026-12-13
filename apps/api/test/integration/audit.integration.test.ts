import { randomUUIDv7 } from 'node:crypto'
import { and, auditLog, eq, organization } from '@ormod/database'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { ServerNotFound, ServerOffline } from '../../src/lib/errors.js'
import { mcpCaller } from '../../src/lib/mcp-caller.js'
import type { LiveRecord } from '../../src/rcon/live.js'
import {
  createAccount,
  signIn as signInAs,
  startApp,
} from '../helpers/integration.js'
import { stubFactory } from '../helpers/stub-rcon.js'

const PASSWORD = 'audit-test-password'

describe('audit hook and rcon client', () => {
  let app: FastifyInstance
  let owner = ''
  let memberCookie = ''
  let organizationId = ''
  let counter = 0
  const stubs = stubFactory()
  const published: LiveRecord[] = []

  const asUser = async (role: string, name: string) => {
    const email = `${role}@example.com`
    await createAccount(app, { email, password: PASSWORD, role, name })
    const { res, cookie } = await signInAs(app, email, PASSWORD)
    expect(res.statusCode).toBe(200)
    return cookie
  }

  const call = (
    cookie: string,
    method: 'POST' | 'PATCH' | 'DELETE',
    url: string,
    payload?: Record<string, unknown>
  ) => {
    return app.inject({ method, url, headers: { cookie }, payload })
  }

  const create = async (cookie = owner, overrides = {}) => {
    counter += 1
    return call(cookie, 'POST', '/api/servers', {
      name: `Audited ${counter}`,
      host: `audit${counter}.example.com`,
      port: 27_015,
      password: 'rcon-secret',
      ...overrides,
    })
  }

  const rowsFor = (action: string, target: string) => {
    return app.db
      .select()
      .from(auditLog)
      .where(and(eq(auditLog.action, action), eq(auditLog.target, target)))
  }

  // the hook runs after the response is sent, so the row can land later
  const rowFor = (action: string, target: string) => {
    return vi.waitFor(async () => {
      const [row] = await rowsFor(action, target)
      expect(row).toBeDefined()
      return row!
    })
  }

  beforeAll(async () => {
    app = (await startApp({}, { createRcon: stubs.createRcon })).app
    owner = await asUser('owner', 'Olive Owner')
    memberCookie = await asUser('member', 'Mia Member')
    const [org] = await app.db.select().from(organization)
    organizationId = org!.id
    app.live.on('record', (record) => {
      published.push(record)
    })
  })

  afterAll(async () => {
    await app?.close()
  })

  it('writes one row for a created server and redacts the password', async () => {
    const res = await create(owner, { name: 'First' })
    expect(res.statusCode).toBe(201)
    const { id } = res.json()

    const row = await rowFor('server.create', id)
    expect(row).toMatchObject({
      organizationId,
      actorType: 'user',
      actorLabel: 'Olive Owner',
      channel: 'web',
      serverId: null,
      target: id,
      targetLabel: 'First',
      details: { name: 'First', password: '[redacted]' },
    })
    expect(row.ip).toBeTruthy()
    expect(JSON.stringify(row)).not.toContain('rcon-secret')
    expect(await rowsFor('server.create', id)).toHaveLength(1)
  })

  it('publishes the row on the live bus', async () => {
    const { id } = (await create()).json()
    await call(owner, 'PATCH', `/api/servers/${id}`, { name: 'Live' })
    await vi.waitFor(() => {
      expect(published).toContainEqual(
        expect.objectContaining({
          topic: 'panel_audit',
          serverId: id,
          organizationId,
          data: expect.objectContaining({
            action: 'server.update',
            target: id,
          }),
        })
      )
    })
  })

  it('audits an update with the server id as target', async () => {
    const { id } = (await create()).json()
    const res = await call(owner, 'PATCH', `/api/servers/${id}`, {
      name: 'Renamed',
      password: 'new-secret',
    })
    expect(res.statusCode).toBe(200)
    const row = await rowFor('server.update', id)
    expect(row).toMatchObject({
      serverId: id,
      targetLabel: 'Renamed',
      details: { serverId: id, name: 'Renamed', password: '[redacted]' },
    })
  })

  it('audits a delete with the deleted server id and no label', async () => {
    const { id } = (await create(owner, { name: 'Doomed' })).json()
    const res = await call(owner, 'DELETE', `/api/servers/${id}`)
    expect(res.statusCode).toBe(204)
    const row = await rowFor('server.delete', id)
    expect(row).toMatchObject({
      serverId: id,
      targetLabel: null,
      channel: 'web',
    })
  })

  it('writes nothing for a 4xx', async () => {
    const first = await create(owner, { host: 'dup.example.com' })
    expect(first.statusCode).toBe(201)
    await rowFor('server.create', first.json().id)
    const before = (await app.db.select().from(auditLog)).length

    const duplicate = await create(owner, { host: 'dup.example.com' })
    expect(duplicate.statusCode).toBe(409)
    const forbidden = await create(memberCookie)
    expect(forbidden.statusCode).toBe(403)
    const missing = await call(
      owner,
      'DELETE',
      `/api/servers/${randomUUIDv7()}`
    )
    expect(missing.statusCode).toBe(404)
    const last = (await create()).json()

    await rowFor('server.create', last.id)
    expect((await app.db.select().from(auditLog)).length).toBe(before + 1)
  })

  it('records the channel and actor type of an mcp call', async () => {
    const caller = await app.auth.api.getSession({
      headers: new Headers({ cookie: owner }),
    })
    // the tool handler awaits inject inside the store, like this
    const res = await mcpCaller.run(caller!, async () => {
      counter += 1
      return await app.inject({
        method: 'POST',
        url: '/api/servers',
        payload: {
          name: 'Via mcp',
          host: `mcp${counter}.example.com`,
          port: 27_015,
          password: 'x',
        },
      })
    })
    expect(res.statusCode).toBe(201)
    const row = await rowFor('server.create', res.json().id)
    expect(row).toMatchObject({
      actorType: 'mcp',
      channel: 'mcp',
      actorId: caller!.user.id,
    })
  })

  describe('rcon client', () => {
    it('hides a server that belongs to another community', async () => {
      const { id } = (await create()).json()
      expect(() => {
        return app.rcon.client(id, 'someone-else')
      }).toThrow(ServerNotFound)
      expect(() => {
        return app.rcon.client(randomUUIDv7(), organizationId)
      }).toThrow(ServerNotFound)
    })

    it('refuses a server that is not online', async () => {
      const created = (await create()).json()
      expect(() => {
        return app.rcon.client(created.id, organizationId)
      }).toThrow(ServerOffline)
    })

    it('hands out the connection once the server is online', async () => {
      const created = (await create()).json()
      const stub = stubs.latest(created.host)!
      stub.handlers.set('getplayers', () => {
        return { players: [] }
      })
      stub.becomeReady()
      expect(app.rcon.client(created.id, organizationId)).toBe(stub)
      stub.drop()
      expect(() => {
        return app.rcon.client(created.id, organizationId)
      }).toThrow(ServerOffline)
    })
  })
})
