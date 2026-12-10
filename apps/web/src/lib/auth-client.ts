import { createAuthClient } from 'better-auth/react'
import {
  inferAdditionalFields,
  organizationClient,
  twoFactorClient,
} from 'better-auth/client/plugins'
import { passkeyClient } from '@better-auth/passkey/client'
import { oauthProviderClient } from '@better-auth/oauth-provider/client'
import { ac, roles } from '@ormod/auth/permissions'
import { ApiError, apiFetch } from './api'

export const authClient = createAuthClient({
  plugins: [
    twoFactorClient(),
    passkeyClient(),
    organizationClient({ ac, roles }),
    // carries the signed authorization query through sign-in and consent
    oauthProviderClient(),
    inferAdditionalFields({
      user: { mustChangePassword: { type: 'boolean', required: false } },
    }),
  ],
  fetchOptions: { customFetchImpl: apiFetch },
})

interface AuthError {
  status: number
  code?: string
  message?: string
  // the OAuth endpoints name the code `error`
  error?: string
  retryAfter?: number
}

export const unwrap = <D>(
  res: { data: D; error: null } | { data: null; error: AuthError }
): D => {
  if (res.error) {
    throw new ApiError(
      res.error.status,
      res.error.message ?? 'Request failed',
      res.error.code ?? res.error.error,
      res.error.retryAfter
    )
  }
  return res.data
}
