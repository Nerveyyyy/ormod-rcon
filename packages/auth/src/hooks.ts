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

export const beforeHook = createAuthMiddleware(async (ctx) => {
  if (ctx.path === '/organization/list-members') {
    return refuseMemberList(ctx)
  }
  if (ctx.path === '/change-password') {
    // a stolen session must not outlive the owner's password change
    return { context: { body: { ...ctx.body, revokeOtherSessions: true } } }
  }
  if (ctx.path !== '/change-email') {
    return
  }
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
})

export const afterHook = createAuthMiddleware(async (ctx) => {
  if (isAPIError(ctx.context.returned)) {
    return
  }
  if (ctx.path === '/organization/remove-member') {
    const { member } = ctx.context.returned as { member: { userId: string } }
    const remaining = await ctx.context.adapter.findOne({
      model: 'member',
      where: [{ field: 'userId', value: member.userId }],
    })
    // leaving the last community leaves nothing to sign in to
    if (!remaining) {
      await ctx.context.internalAdapter.deleteUser(member.userId)
    }
    return
  }
  if (ctx.path !== '/change-password') {
    return
  }
  const userId = ctx.context.session?.user?.id
  if (!userId) {
    return
  }
  // updateUser also refreshes the cached sessions the gate reads
  await ctx.context.internalAdapter.updateUser(userId, {
    mustChangePassword: false,
  })
})
