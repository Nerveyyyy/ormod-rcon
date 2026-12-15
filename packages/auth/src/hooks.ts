import type { DbClient } from '@ormod/database'
import { and, eq, inArray, server, serverAccess } from '@ormod/database'
import { BASE_ERROR_CODES } from 'better-auth'
import {
  APIError,
  createAuthMiddleware,
  getSessionFromCtx,
  isAPIError,
} from 'better-auth/api'
import { deleteSessionCookie } from 'better-auth/cookies'
import { findMembership } from './membership.js'
import type { ServerGrant } from './permissions.js'
import { can, hasRole, SERVER_ROLES } from './permissions.js'
import { findSecondFactors, secondFactorRequired } from './second-factor.js'

type HookContext = Parameters<Parameters<typeof createAuthMiddleware>[0]>[0]

interface Invitation {
  organizationId: string
  email: string
  role: string
  status: string
  expiresAt: Date
  serverRoles: ServerGrant[] | null
}

// only someone holding a pending invitation for this email signs up
const checkInvitation = async (ctx: HookContext): Promise<void> => {
  const invitationId = ctx.body?.invitationId
  if (typeof invitationId !== 'string') {
    throw APIError.from('BAD_REQUEST', {
      code: 'EMAIL_PASSWORD_SIGN_UP_DISABLED',
      message: 'sign-up needs an invitation',
    })
  }
  const invitation = await ctx.context.adapter.findOne<Invitation>({
    model: 'invitation',
    where: [{ field: 'id', value: invitationId }],
  })
  if (
    invitation?.status !== 'pending' ||
    invitation.expiresAt < new Date() ||
    invitation.email !== String(ctx.body?.email).toLowerCase()
  ) {
    throw APIError.from('BAD_REQUEST', {
      code: 'INVITATION_NOT_FOUND',
      message: 'invitation not found',
    })
  }
}

// a server deleted since the invite is skipped
const copyServerRoles = async (
  db: DbClient,
  memberId: string,
  invitation: Invitation
): Promise<void> => {
  const grants = invitation.serverRoles ?? []
  const serverIds = grants.flatMap((grant) => {
    return grant.serverId === null ? [] : [grant.serverId]
  })
  const found = new Set(
    serverIds.length === 0
      ? []
      : (
          await db
            .select({ id: server.id })
            .from(server)
            .where(
              and(
                eq(server.organizationId, invitation.organizationId),
                inArray(server.id, serverIds)
              )
            )
        ).map((row) => {
          return row.id
        })
  )
  const rows = grants
    .filter((grant) => {
      return grant.serverId === null || found.has(grant.serverId)
    })
    .map((grant) => {
      return { memberId, serverId: grant.serverId, role: grant.role }
    })
  if (rows.length > 0) await db.insert(serverAccess).values(rows)
}

// what accept-invitation would do, for the account the invitation just made
const joinInvitedCommunity = async (
  ctx: HookContext,
  db: DbClient
): Promise<void> => {
  const session = ctx.context.newSession
  if (!session) {
    return
  }
  // a cancel that lands mid sign-up leaves the account without a community
  const invitation = await ctx.context.adapter.incrementOne<Invitation>({
    model: 'invitation',
    where: [
      { field: 'id', value: ctx.body.invitationId },
      { field: 'status', value: 'pending' },
    ],
    increment: {},
    set: { status: 'accepted' },
  })
  if (!invitation) {
    return
  }
  const joined = await ctx.context.adapter.create<{ id: string }>({
    model: 'member',
    data: {
      organizationId: invitation.organizationId,
      userId: session.user.id,
      role: invitation.role,
      createdAt: new Date(),
    },
  })
  await copyServerRoles(db, joined.id, invitation)
  await ctx.context.internalAdapter.updateSession(session.session.token, {
    activeOrganizationId: invitation.organizationId,
  })
}

// better-auth shows the member list, emails included, to any member
const refuseMemberList = async (ctx: HookContext): Promise<void> => {
  const session = await getSessionFromCtx(ctx)
  if (!session) {
    return
  }
  const member = await ctx.context.adapter.findOne<{ role: string }>({
    model: 'member',
    where: [{ field: 'userId', value: session.user.id }],
  })
  if (!member || !can(member.role, { member: ['update'] })) {
    throw APIError.from('FORBIDDEN', {
      code: 'MEMBER_LIST_FORBIDDEN',
      message: 'your role does not allow this',
    })
  }
}

const forbid = (code: string): never => {
  throw APIError.from('FORBIDDEN', {
    code,
    message: 'your role does not allow this',
  })
}

const asRoleField = (role: unknown): string => {
  return [role].flat().join(',')
}

const callerMember = async (ctx: HookContext) => {
  const session = await getSessionFromCtx(ctx)
  if (!session) {
    return null
  }
  return ctx.context.adapter.findOne<{ role: string; organizationId: string }>({
    model: 'member',
    where: [{ field: 'userId', value: session.user.id }],
  })
}

const invalidServerRoles = (): never => {
  throw APIError.from('BAD_REQUEST', {
    code: 'INVALID_SERVER_ROLES',
    message: 'server roles must list each server once with a valid role',
  })
}

// null or absent is fine, the rest is a list of grants on distinct servers
const parseServerRoles = (value: unknown): ServerGrant[] => {
  if (value === undefined || value === null) {
    return []
  }
  if (!Array.isArray(value) || value.length > 500) {
    return invalidServerRoles()
  }
  const seen = new Set<unknown>()
  for (const grant of value) {
    const { serverId, role } = grant ?? {}
    if (
      (serverId !== null && typeof serverId !== 'string') ||
      !SERVER_ROLES.includes(role) ||
      seen.has(serverId)
    ) {
      return invalidServerRoles()
    }
    seen.add(serverId)
  }
  return value
}

// better-auth stops anyone but an owner at the owner role, admin is ours
const checkInvite = async (ctx: HookContext, db: DbClient): Promise<void> => {
  const caller = await callerMember(ctx)
  if (!caller) {
    return
  }
  if (
    !hasRole(caller.role, 'owner') &&
    hasRole(asRoleField(ctx.body?.role), 'admin')
  ) {
    forbid('YOU_ARE_NOT_ALLOWED_TO_INVITE_USER_WITH_THIS_ROLE')
  }
  const serverIds = parseServerRoles(ctx.body?.serverRoles).flatMap((grant) => {
    return grant.serverId === null ? [] : [grant.serverId]
  })
  if (serverIds.length === 0) {
    return
  }
  const found = await db
    .select({ id: server.id })
    .from(server)
    .where(
      and(
        eq(server.organizationId, caller.organizationId),
        inArray(server.id, serverIds)
      )
    )
  if (found.length !== serverIds.length) {
    throw APIError.from('BAD_REQUEST', {
      code: 'SERVER_NOT_FOUND',
      message: 'server not found',
    })
  }
}

const checkMemberRoleChange = async (ctx: HookContext): Promise<void> => {
  const caller = await callerMember(ctx)
  if (!caller || hasRole(caller.role, 'owner')) {
    return
  }
  const target = await ctx.context.adapter.findOne<{ role: string }>({
    model: 'member',
    where: [{ field: 'id', value: ctx.body?.memberId }],
  })
  if (
    hasRole(asRoleField(ctx.body?.role), 'admin') ||
    (target && (hasRole(target.role, 'admin') || hasRole(target.role, 'owner')))
  ) {
    forbid('YOU_ARE_NOT_ALLOWED_TO_UPDATE_THIS_MEMBER')
  }
}

const checkMemberRemoval = async (ctx: HookContext): Promise<void> => {
  const caller = await callerMember(ctx)
  if (!caller || hasRole(caller.role, 'owner')) {
    return
  }
  const key = String(ctx.body?.memberIdOrEmail)
  let target = await ctx.context.adapter.findOne<{ role: string }>({
    model: 'member',
    where: [{ field: 'id', value: key }],
  })
  if (!target) {
    const found = await ctx.context.internalAdapter.findUserByEmail(key)
    target = found
      ? await ctx.context.adapter.findOne<{ role: string }>({
          model: 'member',
          where: [
            { field: 'userId', value: found.user.id },
            { field: 'organizationId', value: caller.organizationId },
          ],
        })
      : null
  }
  if (target && hasRole(target.role, 'admin')) {
    forbid('YOU_ARE_NOT_ALLOWED_TO_DELETE_THIS_MEMBER')
  }
}

const checkEmailChange = async (ctx: HookContext): Promise<void> => {
  const session = await getSessionFromCtx(ctx)
  if (!session) {
    return
  }
  const credential = await ctx.context.internalAdapter.findCredentialAccount(
    session.user.id
  )
  const password = ctx.body?.password
  if (
    !credential?.password ||
    typeof password !== 'string' ||
    !password ||
    !(await ctx.context.password.verify({
      hash: credential.password,
      password,
    }))
  ) {
    throw APIError.from('BAD_REQUEST', BASE_ERROR_CODES.INVALID_PASSWORD)
  }
  const newEmail = String(ctx.body?.newEmail ?? '').toLowerCase()
  if (
    newEmail !== session.user.email.toLowerCase() &&
    (await ctx.context.internalAdapter.findUserByEmail(newEmail))
  ) {
    throw APIError.from('CONFLICT', {
      code: 'EMAIL_IN_USE',
      message: 'email already in use',
    })
  }
}

const deleteUserWithoutMembership = async (ctx: HookContext): Promise<void> => {
  const { member } = ctx.context.returned as { member: { userId: string } }
  const remaining = await ctx.context.adapter.findOne({
    model: 'member',
    where: [{ field: 'userId', value: member.userId }],
  })
  // leaving the last community leaves nothing to sign in to
  if (!remaining) {
    await ctx.context.internalAdapter.deleteUser(member.userId)
  }
}

const clearMustChangePassword = async (ctx: HookContext): Promise<void> => {
  const userId = ctx.context.session?.user?.id
  if (!userId) {
    return
  }
  // updateUser also refreshes the cached sessions the gate reads
  await ctx.context.internalAdapter.updateUser(userId, {
    mustChangePassword: false,
  })
}

// the two-factor plugin looks this record up, and asks for a code without it
const forgetTrustedDevice = async (ctx: HookContext): Promise<void> => {
  const cookie = ctx.context.createAuthCookie('trust_device')
  const value = await ctx.getSignedCookie(cookie.name, ctx.context.secret)
  const identifier = value ? value.split('!')[1] : undefined
  if (identifier) {
    await ctx.context.internalAdapter.deleteVerificationByIdentifier(identifier)
  }
}

// Runs before the two-factor plugin's own sign-in hook. With a second factor
// required, a password alone never gives a session to an account that has one.
const requireSecondFactor = async (ctx: HookContext, db: DbClient) => {
  const signedIn = ctx.context.newSession
  if (!signedIn) {
    return
  }
  const { id } = signedIn.user
  const membership = await findMembership(db, id)
  if (
    !membership ||
    !(await secondFactorRequired(db, membership.organizationId))
  ) {
    return
  }
  const factors = await findSecondFactors(db, id)
  if (factors.twoFactor) {
    return forgetTrustedDevice(ctx)
  }
  if (!factors.passkey) {
    return
  }
  deleteSessionCookie(ctx)
  await ctx.context.internalAdapter.deleteSession(signedIn.session.token)
  ctx.context.setNewSession(null)
  return ctx.json({ passkeyRequired: true })
}

export const authHooks = (db: DbClient) => {
  return {
    before: createAuthMiddleware(async (ctx) => {
      switch (ctx.path) {
        case '/sign-up/email':
          return checkInvitation(ctx)
        case '/organization/list-members':
          return refuseMemberList(ctx)
        case '/organization/invite-member':
          return checkInvite(ctx, db)
        case '/organization/update-member-role':
          return checkMemberRoleChange(ctx)
        case '/organization/remove-member':
          return checkMemberRemoval(ctx)
        case '/change-password':
          if (
            ctx.body?.newPassword &&
            ctx.body.newPassword === ctx.body.currentPassword
          ) {
            throw APIError.from('BAD_REQUEST', {
              code: 'PASSWORD_UNCHANGED',
              message: 'the new password matches the current one',
            })
          }
          // a stolen session must not outlive the owner's password change
          return {
            context: { body: { ...ctx.body, revokeOtherSessions: true } },
          }
        case '/change-email':
          return checkEmailChange(ctx)
      }
    }),
    after: createAuthMiddleware(async (ctx) => {
      if (isAPIError(ctx.context.returned)) {
        return
      }
      switch (ctx.path) {
        case '/sign-in/email':
          return requireSecondFactor(ctx, db)
        case '/sign-up/email':
          return joinInvitedCommunity(ctx, db)
        case '/organization/remove-member':
          return deleteUserWithoutMembership(ctx)
        case '/change-password':
          return clearMustChangePassword(ctx)
      }
    }),
  }
}
