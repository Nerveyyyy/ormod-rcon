import { and, auditLog, eq, member, user } from '@ormod/database'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  asMember,
  asUser,
  call,
  insertServer,
  startApp,
} from '../helpers/integration.js'

describe('/api/members/:memberId/server-roles', () => {
  let app: FastifyInstance
  let organizationId = ''
  let owner = ''
  let admin = ''
  let plain = ''
  let serverA = ''
  let serverB = ''
  let targetCookie = ''
  let targetId = ''

  const memberIdOf = async (email: string): Promise<string> => {
    const [row] = await app.db
      .select({ id: member.id, organizationId: member.organizationId })
      .from(member)
      .innerJoin(user, eq(user.id, member.userId))
      .where(eq(user.email, email))
    organizationId = row?.organizationId ?? organizationId
    return row?.id ?? ''
  }

  const urlFor = (id: string) => {
    return `/api/members/${id}/server-roles`
  }

  const put = (cookie: string, id: string, items: unknown) => {
    return call(app, cookie, 'PUT', urlFor(id), { items })
  }

  beforeAll(async () => {
    const started = await startApp()
    app = started.app
    owner = await asUser(app, 'owner')
    admin = await asUser(app, 'admin')
    plain = await asUser(app, 'member')
    targetCookie = await asMember(app, 'target')
    targetId = await memberIdOf('target@example.com')
    serverA = await insertServer(app, organizationId, 'A')
    serverB = await insertServer(app, organizationId, 'B')
  }, 180_000)

  afterAll(async () => {
    await app?.close()
  })

  it('lets an owner set and list the roles', async () => {
    const items = [
      { serverId: serverA, role: 'moderator' },
      { serverId: null, role: 'viewer' },
    ]
    const res = await put(owner, targetId, items)
    expect(res.statusCode).toBe(200)
    expect(res.json().items).toHaveLength(2)
    expect(res.json().items).toEqual(expect.arrayContaining(items))

    const list = await call(app, owner, 'GET', urlFor(targetId))
    expect(list.statusCode).toBe(200)
    expect(list.json().items).toEqual(expect.arrayContaining(items))
  })

  it('replaces the whole list', async () => {
    const res = await put(owner, targetId, [
      { serverId: serverB, role: 'manager' },
    ])
    expect(res.json()).toEqual({
      items: [{ serverId: serverB, role: 'manager' }],
    })
    const cleared = await put(owner, targetId, [])
    expect(cleared.json()).toEqual({ items: [] })
  })

  it('lets an admin set the roles of a member', async () => {
    const res = await put(admin, targetId, [
      { serverId: serverA, role: 'viewer' },
    ])
    expect(res.statusCode).toBe(200)
  })

  it('keeps an admin from touching an admin or the owner', async () => {
    for (const name of ['admin', 'owner']) {
      const [row] = await app.db
        .select({ id: member.id })
        .from(member)
        .where(eq(member.role, name))
      const res = await put(admin, row?.id ?? '', [])
      expect(res.statusCode).toBe(403)
      expect(res.json().code).toBe('PERMISSION_DENIED')
    }
  })

  it('refuses a member', async () => {
    expect((await put(plain, targetId, [])).statusCode).toBe(403)
    expect((await call(app, plain, 'GET', urlFor(targetId))).statusCode).toBe(
      403
    )
  })

  it('answers 404 for an unknown member', async () => {
    const res = await put(owner, 'nope', [])
    expect(res.statusCode).toBe(404)
    expect(res.json().code).toBe('MEMBER_NOT_FOUND')
    const list = await call(app, owner, 'GET', urlFor('nope'))
    expect(list.statusCode).toBe(404)
  })

  it('answers 404 for an unknown server', async () => {
    const res = await put(owner, targetId, [
      { serverId: 'nope', role: 'viewer' },
    ])
    expect(res.statusCode).toBe(404)
    expect(res.json().code).toBe('SERVER_NOT_FOUND')
  })

  it('refuses a server listed twice', async () => {
    const res = await put(owner, targetId, [
      { serverId: serverA, role: 'viewer' },
      { serverId: serverA, role: 'manager' },
    ])
    expect(res.statusCode).toBe(400)
    const nulls = await put(owner, targetId, [
      { serverId: null, role: 'viewer' },
      { serverId: null, role: 'manager' },
    ])
    expect(nulls.statusCode).toBe(400)
  })

  it('applies the change to the next request', async () => {
    const url = `/api/servers/${serverA}`
    await put(owner, targetId, [])
    expect((await call(app, targetCookie, 'GET', url)).statusCode).toBe(403)
    await put(owner, targetId, [{ serverId: serverA, role: 'viewer' }])
    expect((await call(app, targetCookie, 'GET', url)).statusCode).toBe(200)
    await put(owner, targetId, [])
    expect((await call(app, targetCookie, 'GET', url)).statusCode).toBe(403)
  })

  it('writes an audit row', async () => {
    await put(owner, targetId, [{ serverId: serverA, role: 'viewer' }])
    const rows = await app.db
      .select()
      .from(auditLog)
      .where(
        and(
          eq(auditLog.action, 'member.set_server_roles'),
          eq(auditLog.target, targetId)
        )
      )
    expect(rows.length).toBeGreaterThan(0)
  })
})
