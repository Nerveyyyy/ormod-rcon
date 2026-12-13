import {
  eq,
  invitation,
  member,
  organization,
  server,
  user,
} from '@ormod/database'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import {
  asUser,
  call,
  cookieOf,
  insertServer,
  startApp,
  TEST_PASSWORD,
} from '../helpers/integration.js'

describe('invitations', () => {
  let app: FastifyInstance
  let owner = ''
  let admin = ''
  let plain = ''
  let counter = 0

  const nextEmail = (): string => {
    counter += 1
    return `invitee${counter}@example.com`
  }

  const invite = (
    cookie: string,
    email: string,
    role = 'member',
    extra: Record<string, unknown> = {}
  ) => {
    return call(app, cookie, 'POST', '/api/auth/organization/invite-member', {
      email,
      role,
      ...extra,
    })
  }

  const invited = async (email: string, role = 'member'): Promise<string> => {
    const res = await invite(owner, email, role)
    expect(res.statusCode).toBe(200)
    return res.json().id
  }

  const signUp = (payload: Record<string, unknown>) => {
    return app.inject({
      method: 'POST',
      url: '/api/auth/sign-up/email',
      payload: { name: 'Invitee', password: TEST_PASSWORD, ...payload },
    })
  }

  const userExists = async (email: string): Promise<boolean> => {
    const rows = await app.db
      .select({ id: user.id })
      .from(user)
      .where(eq(user.email, email))
    return rows.length > 0
  }

  const expectRefused = async (
    payload: Record<string, unknown>,
    code: string
  ): Promise<void> => {
    const res = await signUp(payload)
    expect(res.statusCode).toBe(400)
    expect(res.json().code).toBe(code)
    expect(await userExists(String(payload.email))).toBe(false)
  }

  beforeAll(async () => {
    const started = await startApp()
    app = started.app
    owner = await asUser(app, 'owner')
    admin = await asUser(app, 'admin')
    plain = await asUser(app, 'member')
  }, 180_000)

  afterAll(async () => {
    await app?.close()
  })

  describe('invite-member', () => {
    it('lets an owner invite an admin or a member', async () => {
      for (const role of ['admin', 'member']) {
        const res = await invite(owner, nextEmail(), role)
        expect(res.statusCode).toBe(200)
        expect(res.json()).toMatchObject({ role, status: 'pending' })
      }
    })

    it('lets an admin invite a member', async () => {
      const res = await invite(admin, nextEmail())
      expect(res.statusCode).toBe(200)
    })

    it('refuses a member', async () => {
      const res = await invite(plain, nextEmail())
      expect(res.statusCode).toBe(403)
      expect(res.json().code).toBe(
        'YOU_ARE_NOT_ALLOWED_TO_INVITE_USERS_TO_THIS_ORGANIZATION'
      )
    })

    it('keeps an admin from inviting an admin', async () => {
      const res = await invite(admin, nextEmail(), 'admin')
      expect(res.statusCode).toBe(403)
      expect(res.json().code).toBe(
        'YOU_ARE_NOT_ALLOWED_TO_INVITE_USER_WITH_THIS_ROLE'
      )
    })

    it('keeps an admin from inviting an owner', async () => {
      const res = await invite(admin, nextEmail(), 'owner')
      expect(res.statusCode).toBe(403)
      expect(res.json().code).toBe(
        'YOU_ARE_NOT_ALLOWED_TO_INVITE_USER_WITH_THIS_ROLE'
      )
    })

    it('keeps one pending invitation per email', async () => {
      const email = nextEmail()
      await invited(email)
      const res = await invite(admin, email.toUpperCase())
      expect(res.statusCode).toBe(400)
      expect(res.json().code).toBe(
        'USER_IS_ALREADY_INVITED_TO_THIS_ORGANIZATION'
      )
    })
  })

  describe('server roles', () => {
    let communityId = ''
    let serverA = ''
    let serverB = ''

    const signedUpWith = async (serverRoles: unknown): Promise<string> => {
      const email = nextEmail()
      const res = await invite(owner, email, 'member', { serverRoles })
      expect(res.statusCode).toBe(200)
      const signedUp = await signUp({ email, invitationId: res.json().id })
      expect(signedUp.statusCode).toBe(200)
      return cookieOf(signedUp.headers['set-cookie'])
    }

    const expectInviteRefused = async (
      serverRoles: unknown,
      status: number,
      code: string
    ): Promise<void> => {
      const res = await invite(owner, nextEmail(), 'member', { serverRoles })
      expect(res.statusCode).toBe(status)
      expect(res.json().code).toBe(code)
    }

    beforeAll(async () => {
      const [org] = await app.db
        .select({ id: organization.id })
        .from(organization)
      communityId = org?.id ?? ''
      serverA = await insertServer(app, communityId, 'A')
      serverB = await insertServer(app, communityId, 'B')
    })

    it('copies the invited roles to the new member', async () => {
      const cookie = await signedUpWith([{ serverId: serverA, role: 'viewer' }])
      const ok = await call(app, cookie, 'GET', `/api/servers/${serverA}`)
      expect(ok.statusCode).toBe(200)
      expect(ok.json().role).toBe('viewer')
      const denied = await call(app, cookie, 'GET', `/api/servers/${serverB}`)
      expect(denied.statusCode).toBe(403)
    })

    it('gives every server for a null serverId', async () => {
      const cookie = await signedUpWith([{ serverId: null, role: 'viewer' }])
      for (const id of [serverA, serverB]) {
        const res = await call(app, cookie, 'GET', `/api/servers/${id}`)
        expect(res.statusCode).toBe(200)
      }
    })

    it('gives no server access without roles', async () => {
      const cookie = await signedUpWith(undefined)
      const res = await call(app, cookie, 'GET', '/api/servers')
      expect(res.statusCode).toBe(200)
      expect(res.json().items).toEqual([])
    })

    it('refuses a bad shape', async () => {
      const code = 'INVALID_SERVER_ROLES'
      await expectInviteRefused('viewer', 400, code)
      await expectInviteRefused([{ serverId: null, role: 'owner' }], 400, code)
      await expectInviteRefused([{ serverId: 5, role: 'viewer' }], 400, code)
      await expectInviteRefused(
        [
          { serverId: serverA, role: 'viewer' },
          { serverId: serverA, role: 'manager' },
        ],
        400,
        code
      )
    })

    it('refuses a server of another community or an unknown one', async () => {
      const [other] = await app.db
        .insert(organization)
        .values({
          id: crypto.randomUUID(),
          name: 'Other',
          slug: 'other',
          createdAt: new Date(),
        })
        .returning({ id: organization.id })
      const foreign = await insertServer(app, other?.id ?? '', 'Foreign')
      const code = 'SERVER_NOT_FOUND'
      await expectInviteRefused(
        [{ serverId: foreign, role: 'viewer' }],
        400,
        code
      )
      await expectInviteRefused(
        [{ serverId: 'nope', role: 'viewer' }],
        400,
        code
      )
    })

    it('skips a server deleted before sign-up', async () => {
      const gone = await insertServer(app, communityId, 'Gone')
      const email = nextEmail()
      const res = await invite(owner, email, 'member', {
        serverRoles: [
          { serverId: gone, role: 'viewer' },
          { serverId: serverA, role: 'viewer' },
        ],
      })
      expect(res.statusCode).toBe(200)
      await app.db.delete(server).where(eq(server.id, gone))

      const signedUp = await signUp({ email, invitationId: res.json().id })
      expect(signedUp.statusCode).toBe(200)
      const cookie = cookieOf(signedUp.headers['set-cookie'])
      const list = await call(app, cookie, 'GET', '/api/servers')
      expect(
        list.json().items.map((row: { id: string }) => {
          return row.id
        })
      ).toEqual([serverA])
    })
  })

  describe('list-invitations', () => {
    const list = (cookie: string) => {
      return call(app, cookie, 'GET', '/api/auth/organization/list-invitations')
    }

    it('shows staff the invitations, owner ones to owners only', async () => {
      const ownerInvite = await invited(nextEmail(), 'owner')
      const memberInvite = await invited(nextEmail())

      const ids = async (cookie: string): Promise<string[]> => {
        const res = await list(cookie)
        expect(res.statusCode).toBe(200)
        return res.json().map((row: { id: string }) => {
          return row.id
        })
      }
      expect(await ids(owner)).toEqual(
        expect.arrayContaining([ownerInvite, memberInvite])
      )
      const seenByAdmin = await ids(admin)
      expect(seenByAdmin).toContain(memberInvite)
      expect(seenByAdmin).not.toContain(ownerInvite)
    })

    it('refuses a member', async () => {
      expect((await list(plain)).statusCode).toBe(403)
    })
  })

  describe('/api/invitations/:invitationId', () => {
    it('shows the email and community to anyone with the link', async () => {
      const email = nextEmail()
      const id = await invited(email)
      const res = await app.inject({ url: `/api/invitations/${id}` })
      expect(res.statusCode).toBe(200)
      expect(res.json()).toEqual({ email, communityName: 'Ormod' })
    })

    it('answers 404 for an unknown id', async () => {
      const res = await app.inject({ url: '/api/invitations/nope' })
      expect(res.statusCode).toBe(404)
      expect(res.json().code).toBe('INVITATION_NOT_FOUND')
    })
  })

  describe('sign-up through a link', () => {
    it('signs up the invitee into the community with the invited role', async () => {
      const email = nextEmail()
      const invitationId = await invited(email, 'admin')

      const res = await signUp({ email: email.toUpperCase(), invitationId })
      expect(res.statusCode).toBe(200)
      const cookie = cookieOf(res.headers['set-cookie'])

      const role = await call(
        app,
        cookie,
        'GET',
        '/api/auth/organization/get-active-member-role'
      )
      expect(role.json().role).toBe('admin')
      expect((await call(app, cookie, 'GET', '/api/servers')).statusCode).toBe(
        200
      )
      const [row] = await app.db
        .select({ status: invitation.status })
        .from(invitation)
        .where(eq(invitation.id, invitationId))
      expect(row?.status).toBe('accepted')

      const used = await app.inject({ url: `/api/invitations/${invitationId}` })
      expect(used.statusCode).toBe(404)
    })

    it('still refuses a sign-up without an invitation afterwards', async () => {
      await expectRefused(
        { email: nextEmail() },
        'EMAIL_PASSWORD_SIGN_UP_DISABLED'
      )
    })

    it('refuses another email', async () => {
      const invitationId = await invited(nextEmail())
      await expectRefused(
        { email: nextEmail(), invitationId },
        'INVITATION_NOT_FOUND'
      )
    })

    it('refuses an unknown invitation', async () => {
      await expectRefused(
        { email: nextEmail(), invitationId: 'nope' },
        'INVITATION_NOT_FOUND'
      )
    })

    it('refuses an expired invitation', async () => {
      const email = nextEmail()
      const invitationId = await invited(email)
      await app.db
        .update(invitation)
        .set({ expiresAt: new Date(Date.now() - 1000) })
        .where(eq(invitation.id, invitationId))
      await expectRefused({ email, invitationId }, 'INVITATION_NOT_FOUND')
    })

    it('refuses a used invitation', async () => {
      const email = nextEmail()
      const invitationId = await invited(email)
      expect((await signUp({ email, invitationId })).statusCode).toBe(200)
      const again = await signUp({ email: nextEmail(), invitationId })
      expect(again.statusCode).toBe(400)
      expect(again.json().code).toBe('INVITATION_NOT_FOUND')
    })
  })

  describe('cancel-invitation', () => {
    const cancel = (cookie: string, invitationId: string) => {
      return call(
        app,
        cookie,
        'POST',
        '/api/auth/organization/cancel-invitation',
        { invitationId }
      )
    }

    it('lets an admin cancel, and the link stops working', async () => {
      const email = nextEmail()
      const invitationId = await invited(email)

      expect((await cancel(plain, invitationId)).statusCode).toBe(403)
      const res = await cancel(admin, invitationId)
      expect(res.statusCode).toBe(200)
      expect(res.json().status).toBe('canceled')

      const lookup = await app.inject({
        url: `/api/invitations/${invitationId}`,
      })
      expect(lookup.statusCode).toBe(404)
      await expectRefused({ email, invitationId }, 'INVITATION_NOT_FOUND')
    })
  })

  it('leaves the invitee one membership', async () => {
    const email = nextEmail()
    const invitationId = await invited(email)
    const res = await signUp({ email, invitationId })
    const rows = await app.db
      .select({ id: member.id })
      .from(member)
      .where(eq(member.userId, res.json().user.id))
    expect(rows).toHaveLength(1)
  })
})
