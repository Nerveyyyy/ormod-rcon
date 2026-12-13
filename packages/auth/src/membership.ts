import type { DbClient } from '@ormod/database'
import { and, asc, eq, member, serverAccess } from '@ormod/database'
import type { ServerGrant } from './permissions.js'
import { can } from './permissions.js'

export interface Membership {
  organizationId: string
  role: string
}

// shortcut: without an organization this takes the user's oldest membership,
// which only holds while a user belongs to one
export const findMembership = async (
  db: DbClient,
  userId: string,
  organizationId?: string
): Promise<Membership | null> => {
  const [row] = await db
    .select({ organizationId: member.organizationId, role: member.role })
    .from(member)
    .where(
      and(
        eq(member.userId, userId),
        organizationId ? eq(member.organizationId, organizationId) : undefined
      )
    )
    .orderBy(asc(member.createdAt))
    .limit(1)
  return row ?? null
}

// owners and admins act as manager on every server without a grant
export const findGrants = async (
  db: DbClient,
  userId: string,
  membership: Membership
): Promise<ServerGrant[]> => {
  if (can(membership.role, { server: ['manage'] })) {
    return [{ serverId: null, role: 'manager' }]
  }
  return db
    .select({ serverId: serverAccess.serverId, role: serverAccess.role })
    .from(serverAccess)
    .innerJoin(member, eq(member.id, serverAccess.memberId))
    .where(
      and(
        eq(member.userId, userId),
        eq(member.organizationId, membership.organizationId)
      )
    )
}
