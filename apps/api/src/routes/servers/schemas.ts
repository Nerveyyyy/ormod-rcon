import { z } from 'zod'
import {
  ConnectionStatus,
  listQuery,
  NoContent,
  Page,
  PgText,
  SteamId,
} from '../../lib/schemas.js'

export const ServerRole = z.enum(['viewer', 'moderator', 'manager'])

export type ServerRole = z.output<typeof ServerRole>

export const Server = z.object({
  id: z.string(),
  name: z.string(),
  host: z.string(),
  port: z.int(),
  secure: z.boolean(),
  enabled: z.boolean(),
  maxPlayers: z.int().nullable(),
  reportedName: z.string().nullable(),
  reportedVersion: z.string().nullable(),
  status: ConnectionStatus,
  role: ServerRole,
  createdAt: z.iso.datetime(),
  updatedAt: z.iso.datetime(),
})

export type Server = z.output<typeof Server>

export const ListServersQuery = listQuery({
  sort: ['name', 'host', 'port', 'createdAt'],
  defaultSort: 'name',
  filters: { secure: z.stringbool().optional() },
})

export type ListServersQuery = z.output<typeof ListServersQuery>

export const ServerPage = Page(Server)

export type ServerPage = z.output<typeof ServerPage>

export const ServerParams = z.object({
  serverId: PgText,
})

export const PlayerParams = ServerParams.extend({ steamId: SteamId })

// empty means every server of the community
export const ServerIds = z.array(PgText).max(500)

const ServerFields = {
  name: PgText.trim().min(1).max(100),
  host: PgText.trim().toLowerCase().min(1).max(255),
  port: z.int().min(1).max(65_535),
  password: z.string().min(1).max(256),
}

export const CreateServerBody = z.object({
  ...ServerFields,
  secure: z.boolean().default(false),
  enabled: z.boolean().default(true),
})

export type CreateServerBody = z.output<typeof CreateServerBody>

// no defaults here, an omitted field keeps its stored value
export const UpdateServerBody = z
  .object({ ...ServerFields, secure: z.boolean(), enabled: z.boolean() })
  .partial()

export type UpdateServerBody = z.output<typeof UpdateServerBody>

export const listServersSchema = {
  querystring: ListServersQuery,
  response: { 200: ServerPage },
}

export const createServerSchema = {
  body: CreateServerBody,
  response: { 201: Server },
}

export const getServerSchema = {
  params: ServerParams,
  response: { 200: Server },
}

export const updateServerSchema = {
  params: ServerParams,
  body: UpdateServerBody,
  response: { 200: Server },
}

export const deleteServerSchema = {
  params: ServerParams,
  response: { 204: NoContent },
}
