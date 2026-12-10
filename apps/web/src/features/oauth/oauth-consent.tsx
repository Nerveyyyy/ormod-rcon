import type { JSX } from 'react'
import { useQuery } from '@tanstack/react-query'
import { m } from '@/paraglide/messages.js'
import { AuthForegroundCard } from '@/components/auth/auth-foreground-card'
import { LoadingCard } from '@/components/auth/loading-card'
import { Button } from '@/components/ui/button'
import { FormError } from '@/components/ui/form-error'
import { errorMessage } from '@/lib/errors'
import { oauthClientQueryOptions, useConsent } from './queries'

interface Props {
  clientId: string
  user: string
  redirectUri?: string
}

export const OAuthRequestInvalid = (): JSX.Element => {
  return (
    <AuthForegroundCard
      title={m.oauth_invalid_title()}
      subtitle={m.oauth_invalid_subtitle()}
    />
  )
}

export const OAuthConsent = ({
  clientId,
  user,
  redirectUri,
}: Props): JSX.Element => {
  const client = useQuery(oauthClientQueryOptions(clientId))
  const consent = useConsent()
  // stays disabled while the browser follows the redirect
  const busy = consent.isPending || consent.isSuccess

  const host = URL.canParse(redirectUri ?? '')
    ? new URL(redirectUri as string).host
    : undefined

  if (client.isPending) return <LoadingCard />
  if (!client.data) return <OAuthRequestInvalid />

  return (
    <AuthForegroundCard
      title={m.oauth_consent_title()}
      subtitle={m.oauth_consent_subtitle({
        client: client.data.client_name ?? m.oauth_consent_unnamed(),
        user,
      })}
    >
      <div className="auth-form auth-form--stacked">
        {host && (
          <p className="text-sm text-muted-foreground">
            {m.oauth_consent_returns_to({ host })}
          </p>
        )}
        {consent.error && (
          <FormError className="mb-3">{errorMessage(consent.error)}</FormError>
        )}
        <Button
          type="button"
          variant="glow"
          size="lg"
          className="mt-1 w-full"
          disabled={busy}
          onClick={() => {
            consent.mutate(true)
          }}
        >
          {busy && consent.variables
            ? m.oauth_consent_allowing()
            : m.oauth_consent_allow()}
        </Button>
        <Button
          type="button"
          variant="subtle"
          size="md"
          className="w-full"
          disabled={busy}
          onClick={() => {
            consent.mutate(false)
          }}
        >
          {m.oauth_consent_deny()}
        </Button>
      </div>
    </AuthForegroundCard>
  )
}
