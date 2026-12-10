import { BASE_ERROR_CODES } from 'better-auth'
import {
  APIError,
  createAuthMiddleware,
  getSessionFromCtx,
  isAPIError,
} from 'better-auth/api'
import { can } from './permissions.js'

type HookContext = Parameters<Parameters<typeof createAuthMiddleware>[0]>[0]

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

export const beforeHook = createAuthMiddleware(async (ctx) => {
  switch (ctx.path) {
    case '/organization/list-members':
      return refuseMemberList(ctx)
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
      return { context: { body: { ...ctx.body, revokeOtherSessions: true } } }
    case '/change-email':
      return checkEmailChange(ctx)
  }
})

export const afterHook = createAuthMiddleware(async (ctx) => {
  if (isAPIError(ctx.context.returned)) {
    return
  }
  switch (ctx.path) {
    case '/organization/remove-member':
      return deleteUserWithoutMembership(ctx)
    case '/change-password':
      return clearMustChangePassword(ctx)
  }
})
