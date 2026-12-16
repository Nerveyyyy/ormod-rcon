import type { AdminList } from 'ormod-rcon'
import { PERMISSION_LEVELS } from 'ormod-rcon'
import { z } from 'zod'
import { NoContent, SteamId } from '#lib/schemas.js'
import { PlayerParams, ServerParams } from '#routes/servers/schemas.js'

export const Permission = z.enum(PERMISSION_LEVELS)

export const AdminsResponse = z.object({
  admins: z.array(z.object({ steamId: z.string(), permission: Permission })),
}) satisfies z.ZodType<AdminList>

export const AdminBody = z.object({
  steamId: SteamId,
  permission: Permission,
})

export const listAdminsSchema = {
  params: ServerParams,
  response: { 200: AdminsResponse },
}

export const setAdminSchema = {
  params: ServerParams,
  body: AdminBody,
  response: { 204: NoContent },
}

export const removeAdminSchema = {
  params: PlayerParams,
  response: { 204: NoContent },
}
