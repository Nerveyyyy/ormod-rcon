import { z } from 'zod'
import { SteamIdParams } from '#routes/players/schemas.js'
import { Permission } from '#routes/servers/_serverId/admins/schemas.js'

export const CommunityAdmin = z.object({
  steamId: z.string(),
  name: z.string().nullable(),
  permission: Permission.nullable(),
  servers: z.array(z.object({ serverId: z.string(), permission: Permission })),
})

export type CommunityAdmin = z.output<typeof CommunityAdmin>

export const CommunityAdmins = z.object({
  items: z.array(CommunityAdmin),
  unreachedServerIds: z.array(z.string()),
})

export type CommunityAdmins = z.output<typeof CommunityAdmins>

export const FailedServers = z.object({ failedServerIds: z.array(z.string()) })

export const CommunityAdminBody = z.object({ permission: Permission })

export const listCommunityAdminsSchema = {
  response: { 200: CommunityAdmins },
}

export const setCommunityAdminSchema = {
  params: SteamIdParams,
  body: CommunityAdminBody,
  response: { 200: FailedServers },
}

export const removeCommunityAdminSchema = {
  params: SteamIdParams,
  response: { 200: FailedServers },
}
