const SERVER_ERROR_CODES = [
  'UNKNOWN_COMMAND',
  'INVALID_ARGS',
  'INTERNAL_ERROR',
  'PLAYER_NOT_ONLINE',
  'PLAYER_NOT_FOUND',
  'SERVER_BUSY',
] as const

type ServerErrorCode = (typeof SERVER_ERROR_CODES)[number]

export type DisconnectCode =
  | 'AUTH_FAILED'
  | 'CONNECT_FAILED'
  | 'DISCONNECTED'
  | 'TIMEOUT'

export type RconErrorCode =
  | ServerErrorCode
  | DisconnectCode
  | 'NOT_CONNECTED'
  | 'UNKNOWN_ERROR'

export const isServerErrorCode = (code: string): code is ServerErrorCode => {
  return (SERVER_ERROR_CODES as readonly string[]).includes(code)
}

export class RconError extends Error {
  readonly code: RconErrorCode

  constructor(code: RconErrorCode, message: string) {
    super(message)
    this.name = 'RconError'
    this.code = code
  }
}
