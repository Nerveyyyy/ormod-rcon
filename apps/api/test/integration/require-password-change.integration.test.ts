import { auditLog, eq, member, user } from '@ormod/database'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { asMember, asUser, call, startApp } from '../helpers/integration.js'

describe('/api/members/:memberId/require-password-change', () => {
  let app: FastifyInstance
  let owner = ''
  let admin = ''
  let target = ''
  let targetId = ''

  const force = (cookie: string, id: string) => {
    return call(
      app,
      cookie,
      'POST',
      `/api/members/${id}/require-password-change`
    )
  }

  const idOfRole = async (role: string): Promise<string> => {
    const [row] = await app.db
      .select({ id: member.id })
      .from(member)
      .where(eq(member.role, role))
    return row?.id ?? ''
  }

  beforeAll(async () => {
    const started = await startApp()
    app = started.app
    owner = await asUser(app, 'owner')
    admin = await asUser(app, 'admin')
    target = await asMember(app, 'target')
    const [row] = await app.db
      .select({ id: member.id })
      .from(member)
      .innerJoin(user, eq(user.id, member.userId))
      .where(eq(user.email, 'target@example.com'))
    targetId = row?.id ?? ''
  }, 180_000)

  afterAll(async () => {
    await app?.close()
  })

  it('refuses a member', async () => {
    expect((await force(target, targetId)).statusCode).toBe(403)
  })

  it('keeps an admin from forcing an admin or the owner', async () => {
    for (const role of ['admin', 'owner']) {
      const res = await force(admin, await idOfRole(role))
      expect(res.statusCode).toBe(403)
      expect(res.json().code).toBe('PERMISSION_DENIED')
    }
    expect((await call(app, owner, 'GET', '/api/community')).statusCode).toBe(
      200
    )
  })

  it('answers 404 for an unknown member', async () => {
    const res = await force(owner, 'nope')
    expect(res.statusCode).toBe(404)
    expect(res.json().code).toBe('MEMBER_NOT_FOUND')
  })

  it('blocks a signed-in member at once and records it', async () => {
    const before = await call(app, target, 'GET', '/api/community')
    expect(before.statusCode).toBe(200)

    expect((await force(admin, targetId)).statusCode).toBe(204)

    const after = await call(app, target, 'GET', '/api/community')
    expect(after.statusCode).toBe(403)
    expect(after.json().code).toBe('PASSWORD_CHANGE_REQUIRED')
    const rows = await app.db
      .select()
      .from(auditLog)
      .where(eq(auditLog.action, 'member.require_password_change'))
    expect(
      rows.some((row) => {
        return row.target === targetId
      })
    ).toBe(true)
  })

  it('lets the owner force an admin', async () => {
    expect((await force(owner, await idOfRole('admin'))).statusCode).toBe(204)
    const res = await call(app, admin, 'GET', '/api/community')
    expect(res.json().code).toBe('PASSWORD_CHANGE_REQUIRED')
  })
})
