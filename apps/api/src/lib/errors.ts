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

export type ErrorCode =
  | InstanceType<typeof PasswordChangeRequired>['code']
  | InstanceType<typeof OriginNotAllowed>['code']
