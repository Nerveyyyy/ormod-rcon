import { hasRole } from '@ormod/auth'
import type { DbClient } from '@ormod/database'
import { and, eq, member } from '@ormod/database'
import { MemberNotFound, PermissionDenied } from '#lib/errors.js'
import type { Handler } from '#lib/server.js'
import type { requirePasswordChangeSchema } from './schemas.js'

interface FoundMember {
  userId: string
  role: string
}

export const findMember = async (
  db: DbClient,
  organizationId: string,
  memberId: string
): Promise<FoundMember> => {
  const [row] = await db
    .select({ userId: member.userId, role: member.role })
    .from(member)
    .where(
      and(eq(member.id, memberId), eq(member.organizationId, organizationId))
    )
  if (!row) throw new MemberNotFound()
  return row
}

// admins manage members, not each other or the owner
export const findManageableMember = async (
  db: DbClient,
  caller: { organizationId: string; role: string },
  memberId: string
): Promise<FoundMember> => {
  const target = await findMember(db, caller.organizationId, memberId)
  if (
    !hasRole(caller.role, 'owner') &&
    (hasRole(target.role, 'owner') || hasRole(target.role, 'admin'))
  ) {
    throw new PermissionDenied()
  }
  return target
}

export const requirePasswordChange: Handler<
  typeof requirePasswordChangeSchema
> = async (request, reply) => {
  const { db, auth } = request.server
  const { userId } = await findManageableMember(
    db,
    request.member,
    request.params.memberId
  )
  const { internalAdapter } = await auth.$context
  // updateUser also refreshes the cached sessions, so it applies at once
  await internalAdapter.updateUser(userId, { mustChangePassword: true })
  return reply.status(204).send()
}
