import type { AdminList } from 'ormod-rcon'
import { PERMISSION_LEVELS, STEAM_ID } from 'ormod-rcon'
import { z } from 'zod'
import { ServerParams } from '../../schemas.js'

const SteamId = z.string().regex(STEAM_ID, 'not a SteamID64')

const Permission = z.enum(PERMISSION_LEVELS)

export const AdminsResponse = z.object({
  admins: z.array(z.object({ steamId: z.string(), permission: Permission })),
}) satisfies z.ZodType<AdminList>

export const AdminBody = z.object({
  steamId: SteamId,
  permission: Permission,
})

export const AdminEntryParams = ServerParams.extend({ steamId: SteamId })
