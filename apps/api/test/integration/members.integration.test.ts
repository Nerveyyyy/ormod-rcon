import { randomUUIDv7 } from 'node:crypto'
import { eq, member, organization, user } from '@ormod/database'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  createAccount,
  signIn,
  startApp,
  TEST_PASSWORD,
} from '../helpers/integration.js'

const UPDATE_FORBIDDEN = 'YOU_ARE_NOT_ALLOWED_TO_UPDATE_THIS_MEMBER'
const DELETE_FORBIDDEN = 'YOU_ARE_NOT_ALLOWED_TO_DELETE_THIS_MEMBER'
const ONLY_OWNER = 'YOU_CANNOT_LEAVE_THE_ORGANIZATION_AS_THE_ONLY_OWNER'
const NO_OWNER = 'YOU_CANNOT_LEAVE_THE_ORGANIZATION_WITHOUT_AN_OWNER'
const ORG_UPDATE_FORBIDDEN = 'YOU_ARE_NOT_ALLOWED_TO_UPDATE_THIS_ORGANIZATION'

describe('members through the organization endpoints', () => {
  let app: FastifyInstance
  let organizationId = ''
  let ownerCookie = ''
  let ownerMemberId = ''
  let counter = 0

  const cookieFor = async (email: string, password = TEST_PASSWORD) => {
    const { res, cookie } = await signIn(app, email, password)
    expect(res.statusCode).toBe(200)
    return cookie
  }

  const addUser = async (role: string) => {
    counter += 1
    const email = `user${counter}@example.com`
    const userId = await createAccount(app, {
      name: `User ${counter}`,
      email,
      password: TEST_PASSWORD,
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
      cookie: await cookieFor(email),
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

  const roleOf = async (memberId: string) => {
    const [row] = await app.db
      .select({ role: member.role })
      .from(member)
      .where(eq(member.id, memberId))
    return row?.role
  }

  const activeRole = (cookie: string) => {
    return app.inject({
      url: '/api/auth/organization/get-active-member-role',
      headers: { cookie },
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

    await createAccount(app, {
      email: 'admin@ormod.local',
      password: TEST_PASSWORD,
    })
    ownerCookie = await cookieFor('admin@ormod.local', TEST_PASSWORD)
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
  })

  it('puts the community on every new session', async () => {
    const plain = await addUser('member')
    const session = await getSession(plain.cookie)
    expect(session.session.activeOrganizationId).toBe(organizationId)
    expect(session.user.mustChangePassword).toBe(false)
  })

  it('reports the active member role', async () => {
    for (const role of ['owner', 'admin', 'member']) {
      const { cookie } = await addUser(role)
      const res = await activeRole(cookie)
      expect(res.statusCode).toBe(200)
      expect(res.json().role).toBe(role)
    }
  })

  it('blocks the role lookup until the password is changed', async () => {
    const email = 'forced@example.com'
    await createAccount(app, {
      email,
      password: TEST_PASSWORD,
      role: 'member',
      mustChangePassword: true,
    })
    const res = await activeRole(await cookieFor(email))
    expect(res.statusCode).toBe(403)
    expect(res.json().code).toBe('PASSWORD_CHANGE_REQUIRED')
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

    const demote = await setRole(admin.cookie, owner.memberId, 'member')
    expect(demote.statusCode).toBe(403)
    expect(demote.json().code).toBe(UPDATE_FORBIDDEN)
    expect(await roleOf(owner.memberId)).toBe('owner')

    const kick = await remove(admin.cookie, owner.memberId)
    expect(kick.statusCode).toBe(400)
    expect(kick.json().code).toBe(ONLY_OWNER)
    expect(await roleOf(owner.memberId)).toBe('owner')

    const grant = await setRole(admin.cookie, target.memberId, 'owner')
    expect(grant.statusCode).toBe(403)
    expect(grant.json().code).toBe(UPDATE_FORBIDDEN)
    expect(await roleOf(target.memberId)).toBe('member')

    const up = await setRole(target.cookie, admin.memberId, 'member')
    expect(up.statusCode).toBe(403)
    expect(up.json().code).toBe(UPDATE_FORBIDDEN)
    expect(await roleOf(admin.memberId)).toBe('admin')

    const promote = await setRole(admin.cookie, target.memberId, 'admin')
    expect(promote.statusCode).toBe(403)
    expect(promote.json().code).toBe(UPDATE_FORBIDDEN)
    expect(await roleOf(target.memberId)).toBe('member')
  })

  it('keeps an admin from demoting or removing another admin', async () => {
    const admin = await addUser('admin')
    const other = await addUser('admin')

    const demote = await setRole(admin.cookie, other.memberId, 'member')
    expect(demote.statusCode).toBe(403)
    expect(demote.json().code).toBe(UPDATE_FORBIDDEN)

    const kick = await remove(admin.cookie, other.memberId)
    expect(kick.statusCode).toBe(403)
    expect(kick.json().code).toBe(DELETE_FORBIDDEN)
    const byEmail = await remove(admin.cookie, other.email)
    expect(byEmail.statusCode).toBe(403)
    expect(byEmail.json().code).toBe(DELETE_FORBIDDEN)
    expect(await roleOf(other.memberId)).toBe('admin')
  })

  it('lets an owner promote a member to admin', async () => {
    const target = await addUser('member')
    const ok = await setRole(ownerCookie, target.memberId, 'admin')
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

    const demote = await setRole(ownerCookie, ownerMemberId, 'admin')
    expect(demote.statusCode).toBe(400)
    expect(demote.json().code).toBe(NO_OWNER)
    const kick = await remove(ownerCookie, ownerMemberId)
    expect(kick.statusCode).toBe(400)
    expect(kick.json().code).toBe(ONLY_OWNER)
    expect(await roleOf(ownerMemberId)).toBe('owner')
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
    const [before] = await app.db
      .select({ name: organization.name })
      .from(organization)
    const refused = await rename(admin.cookie, { name: 'Nope' })
    expect(refused.statusCode).toBe(403)
    expect(refused.json().code).toBe(ORG_UPDATE_FORBIDDEN)
    const [after] = await app.db
      .select({ name: organization.name })
      .from(organization)
    expect(after?.name).toBe(before?.name)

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
    const signedIn = await signIn(app, target.email, TEST_PASSWORD)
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
