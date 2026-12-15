import type { DbClient } from '@ormod/database'
import { eq, serverAccess } from '@ormod/database'
import { assertServers } from '#lib/assert-server.js'
import type { Handler } from '#lib/server.js'
import { findManageableMember, findMember } from '../service.js'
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

  await findManageableMember(db, request.member, memberId)
  await assertServers(
    db,
    request.member.organizationId,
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
