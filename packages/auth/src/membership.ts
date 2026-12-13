import type { DbClient } from '@ormod/database'
import { and, asc, eq, member } from '@ormod/database'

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
