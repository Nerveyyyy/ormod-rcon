import { randomUUIDv7 } from 'node:crypto'
import { eq, member, organization, user } from '@ormod/database'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  type Containers,
  createAccount,
  signIn as signInAs,
  startApp,
} from './helpers/integration.js'

const RUN = process.env.RUN_DB_TESTS === '1'
const OWNER_PASSWORD = 'owner-test-password'
const PASSWORD = 'member-test-password'

describe.skipIf(!RUN)('members through the organization endpoints', () => {
  let containers: Containers
  let app: FastifyInstance
  let organizationId = ''
  let ownerCookie = ''
  let ownerMemberId = ''
  let counter = 0

  const signIn = async (email: string, password = PASSWORD) => {
    const { res, cookie } = await signInAs(app, email, password)
    expect(res.statusCode).toBe(200)
    return cookie
  }

  const addUser = async (role: string) => {
    counter += 1
    const email = `user${counter}@example.com`
    const userId = await createAccount(app, {
      name: `User ${counter}`,
      email,
      password: PASSWORD,
      role,
    })
    const [row] = await app.db
      .select({ id: member.id })
      .from(member)
      .where(eq(member.userId, userId))
    return {
      userId,
      memberId: row?.id ?? '',
      email,
      cookie: await signIn(email),
    }
  }

  const setRole = (cookie: string, memberId: string, role: string) => {
    return app.inject({
      method: 'POST',
      url: '/api/auth/organization/update-member-role',
      headers: { cookie },
      payload: { memberId, role },
    })
  }

  const remove = (cookie: string, memberIdOrEmail: string) => {
    return app.inject({
      method: 'POST',
      url: '/api/auth/organization/remove-member',
      headers: { cookie },
      payload: { memberIdOrEmail },
    })
  }

  const getSession = async (cookie: string) => {
    const res = await app.inject({
      url: '/api/auth/get-session',
      headers: { cookie },
    })
    expect(res.statusCode).toBe(200)
    return res.json()
  }

  beforeAll(async () => {
    const started = await startApp()
    app = started.app
    containers = started.containers

    await createAccount(app, {
      email: 'admin@ormod.local',
      password: OWNER_PASSWORD,
    })
    ownerCookie = await signIn('admin@ormod.local', OWNER_PASSWORD)
    const [org] = await app.db
      .select({ id: organization.id })
      .from(organization)
    organizationId = org?.id ?? ''
    const [owner] = await app.db
      .select({ id: member.id })
      .from(member)
      .innerJoin(user, eq(user.id, member.userId))
      .where(eq(user.email, 'admin@ormod.local'))
    ownerMemberId = owner?.id ?? ''
  }, 180_000)

  afterAll(async () => {
    await app?.close()
    await containers?.stop()
  })

  it('puts the community on every new session', async () => {
    const plain = await addUser('member')
    const session = await getSession(plain.cookie)
    expect(session.session.activeOrganizationId).toBe(organizationId)
    expect(session.user.mustChangePassword).toBe(false)
  })

  it('lists members for staff only', async () => {
    const plain = await addUser('member')
    const admin = await addUser('admin')
    const list = (cookie: string) => {
      return app.inject({
        url: '/api/auth/organization/list-members',
        headers: { cookie },
      })
    }

    const res = await list(admin.cookie)
    expect(res.statusCode).toBe(200)
    expect(res.json().members).toContainEqual(
      expect.objectContaining({
        id: plain.memberId,
        user: expect.objectContaining({ email: plain.email }),
      })
    )
    expect((await list(plain.cookie)).statusCode).toBe(403)
  })

  it('keeps an admin from touching an owner or granting owner', async () => {
    const admin = await addUser('admin')
    const owner = await addUser('owner')
    const target = await addUser('member')

    expect(
      (await setRole(admin.cookie, owner.memberId, 'member')).statusCode
    ).toBeGreaterThanOrEqual(400)
    expect(
      (await remove(admin.cookie, owner.memberId)).statusCode
    ).toBeGreaterThanOrEqual(400)
    expect(
      (await setRole(admin.cookie, target.memberId, 'owner')).statusCode
    ).toBeGreaterThanOrEqual(400)
    expect(
      (await setRole(target.cookie, admin.memberId, 'member')).statusCode
    ).toBeGreaterThanOrEqual(400)

    const ok = await setRole(admin.cookie, target.memberId, 'admin')
    expect(ok.statusCode).toBe(200)
    expect(ok.json()).toMatchObject({ id: target.memberId, role: 'admin' })
  })

  it('keeps the last owner', async () => {
    await app.db
      .update(member)
      .set({ role: 'admin' })
      .where(eq(member.role, 'owner'))
    await app.db
      .update(member)
      .set({ role: 'owner' })
      .where(eq(member.id, ownerMemberId))

    expect(
      (await setRole(ownerCookie, ownerMemberId, 'admin')).statusCode
    ).toBeGreaterThanOrEqual(400)
    expect(
      (await remove(ownerCookie, ownerMemberId)).statusCode
    ).toBeGreaterThanOrEqual(400)
    const [row] = await app.db
      .select({ role: member.role })
      .from(member)
      .where(eq(member.id, ownerMemberId))
    expect(row?.role).toBe('owner')
  })

  it('lets only the owner rename the community', async () => {
    const admin = await addUser('admin')
    const rename = (cookie: string, data: Record<string, string>) => {
      return app.inject({
        method: 'POST',
        url: '/api/auth/organization/update',
        headers: { cookie },
        payload: { data },
      })
    }
    expect(
      (await rename(admin.cookie, { name: 'Nope' })).statusCode
    ).toBeGreaterThanOrEqual(400)
    const ok = await rename(ownerCookie, { name: 'Renamed' })
    expect(ok.statusCode).toBe(200)
    expect(ok.json().name).toBe('Renamed')
  })

  it('applies a role change to the next request', async () => {
    const target = await addUser('admin')
    const listMembers = () => {
      return app.inject({
        url: '/api/auth/organization/list-members',
        headers: { cookie: target.cookie },
      })
    }
    expect((await listMembers()).statusCode).toBe(200)
    expect(
      (await setRole(ownerCookie, target.memberId, 'member')).statusCode
    ).toBe(200)
    expect((await listMembers()).statusCode).toBe(403)
  })

  it('deletes the account and its sessions on removal', async () => {
    const target = await addUser('member')
    const res = await remove(ownerCookie, target.memberId)
    expect(res.statusCode).toBe(200)

    expect(await getSession(target.cookie)).toBeNull()
    const rows = await app.db
      .select()
      .from(user)
      .where(eq(user.id, target.userId))
    expect(rows).toHaveLength(0)
    const signedIn = await signInAs(app, target.email, PASSWORD)
    expect(signedIn.res.statusCode).not.toBe(200)
  })

  it('keeps the account while another membership remains', async () => {
    const target = await addUser('member')
    const [other] = await app.db
      .insert(organization)
      .values({
        id: randomUUIDv7(),
        name: 'Other',
        slug: 'other',
        createdAt: new Date(),
      })
      .returning({ id: organization.id })
    await app.db.insert(member).values({
      id: randomUUIDv7(),
      organizationId: other?.id ?? '',
      userId: target.userId,
      role: 'member',
      createdAt: new Date(),
    })

    const res = await remove(ownerCookie, target.memberId)
    expect(res.statusCode).toBe(200)
    const rows = await app.db
      .select()
      .from(user)
      .where(eq(user.id, target.userId))
    expect(rows).toHaveLength(1)
  })
})
