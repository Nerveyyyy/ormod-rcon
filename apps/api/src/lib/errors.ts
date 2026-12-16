import createError from '@fastify/error'
import type * as errors from './errors.js'

export const NotSignedIn = createError('NOT_SIGNED_IN', 'not signed in', 401)
export const PermissionDenied = createError(
  'PERMISSION_DENIED',
  'your role does not allow this',
  403
)
export const PasswordChangeRequired = createError(
  'PASSWORD_CHANGE_REQUIRED',
  'change your password to continue',
  403
)
export const SecondFactorRequired = createError(
  'SECOND_FACTOR_REQUIRED',
  'set up 2FA or a passkey to make changes',
  403
)
export const OwnSecondFactorMissing = createError(
  'OWN_SECOND_FACTOR_MISSING',
  'set up 2FA or a passkey on your own account first',
  409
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
export const PlayerAlreadyBanned = createError(
  'PLAYER_ALREADY_BANNED',
  'that player is already banned on those servers',
  409
)
export const WebhookNotFound = createError(
  'WEBHOOK_NOT_FOUND',
  'webhook not found',
  404
)
export const WebhookTestFailed = createError(
  'WEBHOOK_TEST_FAILED',
  'discord did not accept the test message',
  502
)
export const ScheduleNotFound = createError(
  'SCHEDULE_NOT_FOUND',
  'schedule not found',
  404
)
export const InvalidCron = createError(
  'INVALID_CRON',
  'not a valid cron pattern or time zone',
  400
)
export const PlayerNotFound = createError(
  'PLAYER_NOT_FOUND',
  'no server in this community has seen that player',
  404
)
export const NoteNotFound = createError('NOTE_NOT_FOUND', 'note not found', 404)
export const NoteNotYours = createError(
  'NOTE_NOT_YOURS',
  'only the author can change a note',
  403
)
export const PlayerAlreadyWatched = createError(
  'PLAYER_ALREADY_WATCHED',
  'that player is already on the watch list',
  409
)
export const WatchNotFound = createError(
  'WATCH_NOT_FOUND',
  'that player is not on the watch list',
  404
)
export const InvitationNotFound = createError(
  'INVITATION_NOT_FOUND',
  'this invitation was cancelled, used or has expired',
  404
)
export const MemberNotFound = createError(
  'MEMBER_NOT_FOUND',
  'member not found',
  404
)
export const MapFileInvalid = createError(
  'MAP_FILE_INVALID',
  'this is not a map file the panel can read',
  400
)
export const MapNotFound = createError('MAP_NOT_FOUND', 'map not found', 404)

// every error above, so the web cannot miss a message for one
export type ErrorCode = InstanceType<
  (typeof errors)[keyof typeof errors]
>['code']
