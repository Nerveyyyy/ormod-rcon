import { EventEmitter } from 'node:events'
import type {
  anticheatAlert,
  auditLog,
  chatMessage,
  gameAudit,
  playerDeath,
  playerSession,
} from '@ormod/database'
import type { ServerInfo } from 'ormod-rcon'
import type { ConnectionStatus } from './status.js'

interface Origin {
  serverId: string
  organizationId: string
}

export type LiveRecord = Origin &
  (
    | { topic: 'session'; data: typeof playerSession.$inferSelect }
    | { topic: 'chat'; data: typeof chatMessage.$inferSelect }
    | { topic: 'death'; data: typeof playerDeath.$inferSelect }
    | { topic: 'anticheat'; data: typeof anticheatAlert.$inferSelect }
    | { topic: 'game_audit'; data: typeof gameAudit.$inferSelect }
    | { topic: 'panel_audit'; data: typeof auditLog.$inferSelect }
  )

interface LiveEvents {
  status: [Origin & { status: ConnectionStatus }]
  info: [Origin & { info: ServerInfo }]
  record: [LiveRecord]
}

export type Live = EventEmitter<LiveEvents>

export const createLive = (): Live => {
  return new EventEmitter<LiveEvents>({ captureRejections: true })
}
