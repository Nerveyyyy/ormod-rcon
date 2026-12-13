import createError from '@fastify/error'

export const PasswordChangeRequired = createError(
  'PASSWORD_CHANGE_REQUIRED',
  'change your password to continue',
  403
)
export const OriginNotAllowed = createError(
  'ORIGIN_NOT_ALLOWED',
  'this request did not come from the dashboard',
  403
)
export const SetupRequired = createError(
  'SETUP_REQUIRED',
  'finish the first-boot setup to continue',
  403
)
export const SetupExpired = createError(
  'SETUP_EXPIRED',
  'the setup window closed, restart the api to finish setup',
  403
)
export const InvalidCursor = createError(
  'INVALID_CURSOR',
  'the list cursor is invalid or belongs to another sort',
  400
)
export const ServerNotFound = createError(
  'SERVER_NOT_FOUND',
  'server not found',
  404
)
export const ServerExists = createError(
  'SERVER_EXISTS',
  'a server with this host and port already exists',
  409
)
export const ServerOffline = createError(
  'SERVER_OFFLINE',
  'the game server is not connected',
  409
)
export const PlayerNotOnline = createError(
  'PLAYER_NOT_ONLINE',
  'that player is not online',
  409
)
export const GameCommandFailed = createError(
  'GAME_COMMAND_FAILED',
  'the game server could not run the command',
  502
)

export const BanNotFound = createError('BAN_NOT_FOUND', 'ban not found', 404)
export const BanAlreadyLifted = createError(
  'BAN_ALREADY_LIFTED',
  'this ban is already lifted',
  409
)

export type ErrorCode =
  | InstanceType<typeof PasswordChangeRequired>['code']
  | InstanceType<typeof OriginNotAllowed>['code']
  | InstanceType<typeof SetupRequired>['code']
  | InstanceType<typeof SetupExpired>['code']
  | InstanceType<typeof InvalidCursor>['code']
  | InstanceType<typeof ServerNotFound>['code']
  | InstanceType<typeof ServerExists>['code']
  | InstanceType<typeof ServerOffline>['code']
  | InstanceType<typeof PlayerNotOnline>['code']
  | InstanceType<typeof GameCommandFailed>['code']
  | InstanceType<typeof BanNotFound>['code']
  | InstanceType<typeof BanAlreadyLifted>['code']
