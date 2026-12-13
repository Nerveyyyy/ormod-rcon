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
import type { ConnectionStatus } from '../lib/schemas.js'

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

export interface LiveEvents {
  status: [Origin & { status: ConnectionStatus }]
  info: [Origin & { info: ServerInfo }]
  record: [LiveRecord]
  // a ban or kick the panel sent, once per action
  moderation: [
    {
      organizationId: string
      kind: 'ban' | 'kick'
      steamId: string
      reason: string | null
      serverIds: string[]
    },
  ]
}

export type Live = EventEmitter<LiveEvents>

export const createLive = (): Live => {
  const live = new EventEmitter<LiveEvents>({ captureRejections: true })
  // every open stream adds a listener
  live.setMaxListeners(0)
  return live
}
