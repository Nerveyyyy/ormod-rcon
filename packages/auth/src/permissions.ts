import { and, asc, eq } from 'drizzle-orm'
import { type DbClient, member } from '@ormod/database'
import {
  createAccessControl,
  type Role,
  type RoleAuthorizeRequest,
} from 'better-auth/plugins/access'
import {
  adminAc,
  defaultStatements,
  memberAc,
  ownerAc,
} from 'better-auth/plugins/organization/access'

const statement = {
  ...defaultStatements,
} as const

export type Permissions = RoleAuthorizeRequest<typeof statement>

export const ac = createAccessControl(statement)

export const roles: Partial<Record<string, Role>> = {
  owner: ac.newRole({
    ...ownerAc.statements,
  }),
  // renaming the community is the owner's call
  admin: ac.newRole({
    ...adminAc.statements,
    organization: [],
  }),
  member: ac.newRole({
    ...memberAc.statements,
  }),
}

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

export const hasRole = (roleField: string, name: string): boolean => {
  return roleField.split(',').includes(name)
}

// allowed when any role the member holds grants the permission
export const can = (roleField: string, permissions: Permissions): boolean => {
  return Object.entries(roles).some(([name, role]) => {
    return hasRole(roleField, name) && role?.authorize(permissions).success
  })
}
