import { TWO_FACTOR_ERROR_CODES } from 'better-auth/plugins'
import { afterEach, describe, it, expect, vi } from 'vitest'
import { ApiError, NetworkError } from '@/lib/api'
import { errorMessage, SessionNotSavedError } from '@/lib/errors'

describe('errorMessage', () => {
  afterEach(() => {
    vi.unstubAllGlobals()
  })

  it('maps a known code to its message', () => {
    expect(
      errorMessage(new ApiError(401, 'raw', 'INVALID_EMAIL_OR_PASSWORD'))
    ).toBe('Invalid email or password.')
  })

  it('falls back to the generic message for unknown codes', () => {
    expect(errorMessage(new ApiError(400, 'raw text', 'NOPE'))).toBe(
      'Something went wrong. Try again.'
    )
  })

  it('falls back to the status when the error has no code', () => {
    expect(errorMessage(new ApiError(403, 'forbidden'))).toBe(
      "You don't have permission to do that."
    )
    expect(errorMessage(new ApiError(429, 'slow down'))).toBe(
      'Too many attempts. Wait a moment and try again.'
    )
  })

  it('shows the wait when a 429 carries one', () => {
    expect(errorMessage(new ApiError(429, 'slow down', undefined, 24.2))).toBe(
      'Too many attempts. Try again in 25s.'
    )
  })

  it.each([
    [
      400,
      'AUTH_CANCELLED',
      'The passkey prompt was cancelled or timed out. Try again.',
    ],
    [
      400,
      'ERROR_CEREMONY_ABORTED',
      'The passkey prompt was cancelled or timed out. Try again.',
    ],
    [
      400,
      'ERROR_PASSTHROUGH_SEE_CAUSE_PROPERTY',
      'The passkey prompt was cancelled or timed out. Try again.',
    ],
    [
      429,
      'ACCOUNT_TEMPORARILY_LOCKED',
      'Too many wrong codes. Two-factor sign-in is locked for now, try again later.',
    ],
    [
      403,
      'SESSION_NOT_FRESH',
      'For your security, sign out and sign in again, then retry.',
    ],
    [400, 'INVALID_EMAIL', 'Enter a valid email address.'],
    [
      400,
      'YOU_CANNOT_LEAVE_THE_ORGANIZATION_AS_THE_ONLY_OWNER',
      "The last owner can't be removed or demoted.",
    ],
    [
      400,
      'YOU_CANNOT_LEAVE_THE_ORGANIZATION_WITHOUT_AN_OWNER',
      "The last owner can't be removed or demoted.",
    ],
    [
      401,
      'PASSKEY_NOT_FOUND',
      'This passkey is not registered here any more. Sign in another way.',
    ],
    [
      400,
      'ERROR_AUTHENTICATOR_PREVIOUSLY_REGISTERED',
      'This device already has a passkey for your account.',
    ],
    [
      429,
      'TOO_MANY_ATTEMPTS_REQUEST_NEW_CODE',
      'Too many wrong codes. Sign in again to get a new code.',
    ],
  ])('maps %i %s by code', (status, code, text) => {
    expect(errorMessage(new ApiError(status, 'raw', code))).toBe(text)
  })

  it.each(Object.keys(TWO_FACTOR_ERROR_CODES))(
    'maps the better-auth code %s',
    (code) => {
      expect(errorMessage(new ApiError(400, 'raw', code))).not.toBe(
        errorMessage(new ApiError(400, 'raw', 'NOPE'))
      )
    }
  )

  it('maps a codeless 404 by status', () => {
    expect(errorMessage(new ApiError(404, 'not found'))).toBe(
      'That no longer exists. It may have been removed already.'
    )
  })

  it('falls back to the generic message for non-api errors', () => {
    expect(errorMessage(new TypeError('Failed to fetch'))).toBe(
      'Something went wrong. Try again.'
    )
  })

  it('maps a network failure', () => {
    expect(errorMessage(new NetworkError('x'))).toBe(
      "Can't reach the server. Check your connection and try again."
    )
  })

  it.each([
    [401, 'Your session has ended. Sign in again.'],
    [503, 'The server is busy or restarting. Try again in a moment.'],
    [502, 'The server ran into a problem. Try again.'],
    [500, 'The server ran into a problem. Try again.'],
  ])('maps a codeless %i by status', (status, text) => {
    expect(errorMessage(new ApiError(status, 'raw'))).toBe(text)
  })

  it('keeps the status message for an unmapped code', () => {
    expect(errorMessage(new ApiError(403, 'raw', 'NOPE'))).toBe(
      "You don't have permission to do that."
    )
  })

  it('lets a code win over the status', () => {
    expect(errorMessage(new ApiError(401, 'raw', 'INVALID_CODE'))).toBe(
      'Invalid code. Check it and try again.'
    )
  })

  it.each(['INVALID_ORIGIN', 'MISSING_OR_NULL_ORIGIN', 'ORIGIN_NOT_ALLOWED'])(
    'names the opened address for %s',
    (code) => {
      const message = errorMessage(new ApiError(403, 'raw', code))
      expect(message).toContain(window.location.origin)
      expect(message).toContain('PUBLIC_URL')
    }
  )

  it('explains a session cookie that was not saved', () => {
    vi.stubGlobal('isSecureContext', true)
    expect(errorMessage(new SessionNotSavedError())).toBe(
      "Your browser didn't keep the sign-in cookie. Open the dashboard at its PUBLIC_URL address and try again."
    )
  })

  it('explains an insecure context when the session was not saved', () => {
    vi.stubGlobal('isSecureContext', false)
    const message = errorMessage(new SessionNotSavedError())
    expect(message).toContain(window.location.origin)
    expect(message).toContain("isn't a secure https address")
  })

  it('keeps the expired-cookie message in a secure context', () => {
    vi.stubGlobal('isSecureContext', true)
    expect(
      errorMessage(new ApiError(401, 'raw', 'INVALID_TWO_FACTOR_COOKIE'))
    ).toBe('Your sign-in session expired. Sign in again.')
  })

  it('blames the insecure context for a lost 2FA cookie', () => {
    vi.stubGlobal('isSecureContext', false)
    expect(
      errorMessage(new ApiError(401, 'raw', 'INVALID_TWO_FACTOR_COOKIE'))
    ).toContain("isn't a secure https address")
  })
})
