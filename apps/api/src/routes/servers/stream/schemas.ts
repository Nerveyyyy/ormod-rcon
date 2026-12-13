import type { ServerInfo } from 'ormod-rcon'
import { z } from 'zod'
import { ConnectionStatus } from '../../../lib/schemas.js'

export const StatusEvent = z.object({
  serverId: z.string(),
  status: ConnectionStatus,
})

export type StatusEvent = z.output<typeof StatusEvent>

export const InfoEvent = z.object({
  serverId: z.string(),
  info: z.custom<ServerInfo>(),
})

export type InfoEvent = z.output<typeof InfoEvent>
