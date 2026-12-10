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

export type ErrorCode =
  | InstanceType<typeof PasswordChangeRequired>['code']
  | InstanceType<typeof OriginNotAllowed>['code']
  | InstanceType<typeof SetupRequired>['code']
  | InstanceType<typeof SetupExpired>['code']
