import { z } from 'zod'
import { listQuery, Page } from '../../lib/list.js'

export const ConnectionStatus = z.object({
  state: z.enum([
    'disabled',
    'connecting',
    'online',
    'retrying',
    'auth_failed',
  ]),
  lastError: z.string().nullable(),
})
export type ConnectionStatus = z.output<typeof ConnectionStatus>

export const Server = z.object({
  id: z.string(),
  name: z.string(),
  host: z.string(),
  port: z.int(),
  secure: z.boolean(),
  enabled: z.boolean(),
  status: ConnectionStatus,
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

// postgres rejects a NUL in text
const noNul = (value: string): boolean => {
  return !value.includes('\0')
}

export const ServerParams = z.object({
  serverId: z.string().refine(noNul),
})

const serverFields = {
  name: z.string().trim().min(1).max(100).refine(noNul),
  host: z.string().trim().toLowerCase().min(1).max(255).refine(noNul),
  port: z.int().min(1).max(65_535),
  password: z.string().min(1).max(256),
}

export const CreateServerBody = z.object({
  ...serverFields,
  secure: z.boolean().default(false),
  enabled: z.boolean().default(true),
})

export type CreateServerBody = z.output<typeof CreateServerBody>

// no defaults here, an omitted field keeps its stored value
export const UpdateServerBody = z
  .object({ ...serverFields, secure: z.boolean(), enabled: z.boolean() })
  .partial()

export type UpdateServerBody = z.output<typeof UpdateServerBody>
