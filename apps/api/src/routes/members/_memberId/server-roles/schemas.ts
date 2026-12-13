import { z } from 'zod'
import { PgText } from '../../../../lib/schemas.js'
import { ServerRole } from '../../../servers/schemas.js'

export const MemberParams = z.object({
  memberId: PgText,
})

export const ServerRoleGrant = z.object({
  // null is every server, current and future
  serverId: PgText.nullable(),
  role: ServerRole,
})

export type ServerRoleGrant = z.output<typeof ServerRoleGrant>

export const ServerRoleList = z.object({
  items: z.array(ServerRoleGrant),
})

export type ServerRoleList = z.output<typeof ServerRoleList>

export const SetServerRolesBody = z.object({
  items: z
    .array(ServerRoleGrant)
    .max(500)
    .refine(
      (items) => {
        return (
          new Set(
            items.map((item) => {
              return item.serverId
            })
          ).size === items.length
        )
      },
      { message: 'a server can appear once' }
    ),
})

export const listServerRolesSchema = {
  params: MemberParams,
  response: { 200: ServerRoleList },
}

export const setServerRolesSchema = {
  params: MemberParams,
  body: SetServerRolesBody,
  response: { 200: ServerRoleList },
}
