export type RconErrorCode =
  | 'UNKNOWN_COMMAND'
  | 'INVALID_ARGS'
  | 'INTERNAL_ERROR'
  | 'PLAYER_NOT_ONLINE'
  | 'PLAYER_NOT_FOUND'
  | 'SERVER_BUSY'
  | 'UNKNOWN_ERROR'
  | 'NOT_CONNECTED'
  | 'TIMEOUT'
  | 'DISCONNECTED'
  | 'AUTH_FAILED'
  | 'CONNECT_FAILED'

export class RconError extends Error {
  readonly code: RconErrorCode

  constructor(code: RconErrorCode, message: string) {
    super(message)
    this.name = 'RconError'
    this.code = code
  }
}
