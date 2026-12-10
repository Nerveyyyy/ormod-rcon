export const HANDSHAKE_TIMEOUT_MS = 5_000
export const PING_INTERVAL_MS = 30_000
export const MIN_BACKOFF_MS = 1_000
export const MAX_BACKOFF_MS = 30_000
export const MAX_PENDING_COMMANDS = 128
// the game drops the socket on a frame over 64 KiB
export const MAX_MESSAGE_LENGTH = 65_536
// a player list or inventory is a few hundred KiB at most
export const MAX_INBOUND_LENGTH = 16_777_216

export interface RconOptions {
  host: string
  port: number
  password: string
  secure?: boolean
  reconnect?: boolean
  timeoutMs?: number
  handshakeTimeoutMs?: number
  pingIntervalMs?: number
  minBackoffMs?: number
  maxBackoffMs?: number
  maxPendingCommands?: number
  maxMessageLength?: number
  maxInboundLength?: number
}

export interface RconInfo {
  serverName: string
  version: string
}
