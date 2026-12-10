import type { JSX } from 'react'
import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { m } from '@/paraglide/messages.js'
import { pageTitle } from '@/lib/page-title'
import { AuthLayout } from '@/components/auth/auth-layout'
import { requireSession } from '@/features/auth/guards'
import { sessionQueryOptions } from '@/features/auth/queries'
import {
  OAuthConsent,
  OAuthRequestInvalid,
} from '@/features/oauth/oauth-consent'

interface ConsentSearch {
  client_id?: string
  redirect_uri?: string
}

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
  validateSearch: (search: Record<string, unknown>): ConsentSearch => {
    return {
      client_id:
        typeof search.client_id === 'string' ? search.client_id : undefined,
      redirect_uri:
        typeof search.redirect_uri === 'string'
          ? search.redirect_uri
          : undefined,
    }
  },
  beforeLoad: requireSession,
  component: ConsentPage,
  head: () => {
    return { meta: [{ title: pageTitle(m.title_oauth_consent()) }] }
  },
})
