import { oauthProviderClient } from '@better-auth/oauth-provider/client'
import { passkeyClient } from '@better-auth/passkey/client'
import { ac, roles } from '@ormod/auth/permissions'
import {
  inferAdditionalFields,
  inferOrgAdditionalFields,
  organizationClient,
  twoFactorClient,
} from 'better-auth/client/plugins'
import { createAuthClient } from 'better-auth/react'
import { ApiError, apiFetch } from './api'

// better-auth's own redirect plugin pushes a history entry; replacing keeps
// the sign-in and consent pages out of Back
type FetchPlugin = NonNullable<
  NonNullable<
    NonNullable<Parameters<typeof createAuthClient>[0]>['fetchOptions']
  >['plugins']
>[number]

const replaceRedirect: FetchPlugin = {
  id: 'replace-redirect',
  name: 'Replace redirect',
  hooks: {
    onSuccess: async (context) => {
      const { url, redirect } = (context.data ?? {}) as {
        url?: string
        redirect?: boolean
      }
      // native clients return to custom schemes, so block only the code ones
      if (redirect && url && !/^\s*(javascript|data|vbscript):/i.test(url)) {
        window.location.replace(url)
      }
    },
  },
}

export const authClient = createAuthClient({
  disableDefaultFetchPlugins: true,
  plugins: [
    twoFactorClient(),
    passkeyClient(),
    organizationClient({
      ac,
      roles,
      schema: inferOrgAdditionalFields({
        invitation: {
          additionalFields: { serverRoles: { type: 'json', required: false } },
        },
      }),
    }),
    // carries the signed authorization query through sign-in and consent
    oauthProviderClient(),
    inferAdditionalFields({
      user: { mustChangePassword: { type: 'boolean', required: false } },
    }),
  ],
  fetchOptions: { customFetchImpl: apiFetch, plugins: [replaceRedirect] },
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
