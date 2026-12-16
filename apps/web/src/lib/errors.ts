import type { ErrorCode } from '@ormod/api/errors'
import { m } from '@/paraglide/messages.js'
import { ApiError, NetworkError } from './api'

export class SessionNotSavedError extends Error {
  constructor() {
    super('Session cookie was not saved')
    this.name = 'SessionNotSavedError'
  }
}

const wrongAddress = (): string => {
  return m.error_wrong_address({ address: window.location.origin })
}

const API_MESSAGES = {
  NOT_SIGNED_IN: m.error_session_expired,
  PERMISSION_DENIED: m.error_forbidden,
  PASSWORD_CHANGE_REQUIRED: m.error_password_change_required,
  SECOND_FACTOR_REQUIRED: m.error_second_factor_required,
  OWN_SECOND_FACTOR_MISSING: m.error_own_second_factor_missing,
  ORIGIN_NOT_ALLOWED: wrongAddress,
  SETUP_REQUIRED: m.error_generic,
  SETUP_EXPIRED: m.error_generic,
  INVALID_CURSOR: m.error_list_outdated,
  SERVER_NOT_FOUND: m.error_server_not_found,
  SERVER_EXISTS: m.error_server_exists,
  SERVER_OFFLINE: m.error_server_offline,
  PLAYER_NOT_ONLINE: m.error_player_not_online,
  GAME_COMMAND_FAILED: m.error_game_command_failed,
  BAN_NOT_FOUND: m.error_ban_not_found,
  BAN_ALREADY_LIFTED: m.error_ban_already_lifted,
  PLAYER_ALREADY_BANNED: m.error_player_already_banned,
  WEBHOOK_NOT_FOUND: m.error_webhook_not_found,
  WEBHOOK_TEST_FAILED: m.error_webhook_test_failed,
  SCHEDULE_NOT_FOUND: m.error_schedule_not_found,
  INVALID_CRON: m.error_invalid_cron,
  PLAYER_NOT_FOUND: m.error_player_not_found,
  NOTE_NOT_FOUND: m.error_note_not_found,
  NOTE_NOT_YOURS: m.error_note_not_yours,
  PLAYER_ALREADY_WATCHED: m.error_player_already_watched,
  WATCH_NOT_FOUND: m.error_watch_not_found,
  INVITATION_NOT_FOUND: m.error_invitation_not_found,
  MEMBER_NOT_FOUND: m.error_member_not_found,
  MAP_FILE_INVALID: m.error_map_file_invalid,
  MAP_NOT_FOUND: m.error_map_not_found,
} satisfies Record<ErrorCode, () => string>

const insecureContext = (): string => {
  return m.error_insecure_context({ address: window.location.origin })
}

const CODE_MESSAGES = new Map<string, () => string>([
  ...Object.entries(API_MESSAGES),
  ['EMAIL_IN_USE', m.error_email_in_use],
  ['USER_IS_ALREADY_INVITED_TO_THIS_ORGANIZATION', m.error_already_invited],
  ['USER_IS_ALREADY_A_MEMBER_OF_THIS_ORGANIZATION', m.error_already_member],
  [
    'YOU_ARE_NOT_ALLOWED_TO_INVITE_USER_WITH_THIS_ROLE',
    m.error_invite_role_not_allowed,
  ],
  ['INVITATION_LIMIT_REACHED', m.error_invitation_limit],
  ['USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL', m.error_user_exists],
  ['YOU_CANNOT_LEAVE_THE_ORGANIZATION_AS_THE_ONLY_OWNER', m.error_last_owner],
  ['YOU_CANNOT_LEAVE_THE_ORGANIZATION_WITHOUT_AN_OWNER', m.error_last_owner],
  ['INVALID_ORIGIN', wrongAddress],
  ['MISSING_OR_NULL_ORIGIN', wrongAddress],
  ['INVALID_EMAIL_OR_PASSWORD', m.error_invalid_credentials],
  ['INVALID_PASSWORD', m.error_invalid_password],
  ['MISSING_RESPONSE', m.error_captcha],
  ['VERIFICATION_FAILED', m.error_captcha],
  ['INVALID_CODE', m.error_invalid_code],
  ['INVALID_BACKUP_CODE', m.error_invalid_backup_code],
  ['INVALID_TWO_FACTOR_COOKIE', m.error_two_factor_expired],
  ['TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE', m.error_two_factor_too_many],
  ['ACCOUNT_TEMPORARILY_LOCKED', m.error_account_locked],
  ['TOTP_ALREADY_ENABLED', m.error_two_factor_already_on],
  ['TOTP_NOT_ENABLED', m.error_two_factor_not_on],
  ['TWO_FACTOR_NOT_ENABLED', m.error_two_factor_not_on],
  ['TOTP_NOT_CONFIGURED', m.error_two_factor_unavailable],
  ['BACKUP_CODES_NOT_ENABLED', m.error_two_factor_unavailable],
  ['OTP_NOT_ENABLED', m.error_two_factor_unavailable],
  ['OTP_NOT_CONFIGURED', m.error_two_factor_unavailable],
  ['OTP_HAS_EXPIRED', m.error_two_factor_unavailable],
  ['SESSION_NOT_FRESH', m.error_session_not_fresh],
  ['INVALID_EMAIL', m.error_invalid_email],
  ['AUTH_CANCELLED', m.error_passkey_cancelled],
  ['ERROR_CEREMONY_ABORTED', m.error_passkey_cancelled],
  ['ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY', m.error_passkey_cancelled],
  ['PASSKEY_NOT_FOUND', m.error_passkey_not_found],
  [
    'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED',
    m.error_passkey_already_registered,
  ],
  ['PASSWORD_TOO_SHORT', m.error_password_too_short],
  ['PASSWORD_TOO_LONG', m.error_password_too_long],
  ['PASSWORD_UNCHANGED', m.error_password_unchanged],
])

// generic server errors carry no code, only a status
const STATUS_MESSAGES = new Map<number, () => string>([
  [401, m.error_session_expired],
  [403, m.error_forbidden],
  [404, m.error_not_found],
  [429, m.error_too_many_attempts],
  [503, m.error_unavailable],
])

export const errorMessage = (error: unknown): string => {
  if (error instanceof NetworkError) return m.error_network()
  if (error instanceof SessionNotSavedError) {
    return window.isSecureContext
      ? m.error_session_not_saved()
      : insecureContext()
  }
  if (!(error instanceof ApiError)) return m.error_generic()
  if (error.code === 'INVALID_TWO_FACTOR_COOKIE' && !window.isSecureContext) {
    return insecureContext()
  }
  const message =
    (error.code ? CODE_MESSAGES.get(error.code) : undefined) ??
    STATUS_MESSAGES.get(error.statusCode)
  if (error.statusCode === 429 && error.retryAfter && !error.code) {
    return m.error_too_many_attempts_wait({
      seconds: Math.ceil(error.retryAfter),
    })
  }
  if (message) return message()
  return error.statusCode >= 500 ? m.error_server() : m.error_generic()
}
