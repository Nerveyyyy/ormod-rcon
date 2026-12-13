import { hasRole } from '@ormod/auth'
import type { DbClient } from '@ormod/database'
import { and, eq, member, serverAccess } from '@ormod/database'
import { assertServers } from '../../../../lib/assert-server.js'
import { MemberNotFound, PermissionDenied } from '../../../../lib/errors.js'
import type { Handler } from '../../../../lib/server.js'
import type {
  listServerRolesSchema,
  ServerRoleList,
  setServerRolesSchema,
} from './schemas.js'

const listGrants = async (
  db: DbClient,
  memberId: string
): Promise<ServerRoleList> => {
  const items = await db
    .select({ serverId: serverAccess.serverId, role: serverAccess.role })
    .from(serverAccess)
    .where(eq(serverAccess.memberId, memberId))
    .orderBy(serverAccess.createdAt, serverAccess.id)
  return { items }
}

const findMember = async (
  db: DbClient,
  organizationId: string,
  memberId: string
): Promise<{ role: string }> => {
  const [row] = await db
    .select({ role: member.role })
    .from(member)
    .where(
      and(eq(member.id, memberId), eq(member.organizationId, organizationId))
    )
  if (!row) throw new MemberNotFound()
  return row
}

export const listServerRoles: Handler<typeof listServerRolesSchema> = async (
  request
) => {
  const { db } = request.server
  const { memberId } = request.params
  await findMember(db, request.member.organizationId, memberId)
  return listGrants(db, memberId)
}

export const setServerRoles: Handler<typeof setServerRolesSchema> = async (
  request
) => {
  const { db } = request.server
  const { memberId } = request.params
  const { items } = request.body
  const { organizationId, role } = request.member

  const target = await findMember(db, organizationId, memberId)
  // admins hand out server roles to members, not to each other
  if (
    !hasRole(role, 'owner') &&
    (hasRole(target.role, 'owner') || hasRole(target.role, 'admin'))
  ) {
    throw new PermissionDenied()
  }
  await assertServers(
    db,
    organizationId,
    items.flatMap((item) => {
      return item.serverId === null ? [] : [item.serverId]
    })
  )

  await db.transaction(async (tx) => {
    await tx.delete(serverAccess).where(eq(serverAccess.memberId, memberId))
    if (items.length > 0) {
      await tx.insert(serverAccess).values(
        items.map((item) => {
          return { memberId, ...item }
        })
      )
    }
  })
  return listGrants(db, memberId)
}
