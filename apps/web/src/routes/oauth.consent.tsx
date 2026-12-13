import { useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import type { JSX } from 'react'
import { z } from 'zod'
import { AuthLayout } from '@/components/auth/auth-layout'
import { requireSession } from '@/features/auth/guards'
import { sessionQueryOptions } from '@/features/auth/queries'
import {
  OAuthConsent,
  OAuthRequestInvalid,
} from '@/features/oauth/oauth-consent'
import { pageTitle } from '@/lib/page-title'
import { m } from '@/paraglide/messages.js'

const consentSearch = z.object({
  client_id: z.string().optional().catch(undefined),
  redirect_uri: z.string().optional().catch(undefined),
})

const ConsentPage = (): JSX.Element => {
  const { client_id: clientId, redirect_uri: redirectUri } = Route.useSearch()
  const user = useQuery(sessionQueryOptions).data?.user.email ?? ''
  return (
    <AuthLayout>
      {clientId ? (
        <OAuthConsent
          clientId={clientId}
          user={user}
          redirectUri={redirectUri}
        />
      ) : (
        <OAuthRequestInvalid />
      )}
    </AuthLayout>
  )
}

// better-auth sends the user here with the signed authorization query, which
// its client plugin reads back from the address bar
export const Route = createFileRoute('/oauth/consent')({
  validateSearch: consentSearch,
  beforeLoad: requireSession,
  component: ConsentPage,
  head: () => {
    return { meta: [{ title: pageTitle(m.title_oauth_consent()) }] }
  },
})
