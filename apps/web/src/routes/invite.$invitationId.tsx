import { useQuery } from '@tanstack/react-query'
import { createFileRoute, Link, useNavigate } from '@tanstack/react-router'
import type { JSX } from 'react'
import { AuthForegroundCard } from '@/components/auth/auth-foreground-card'
import { AuthLayout } from '@/components/auth/auth-layout'
import { LoadingCard } from '@/components/auth/loading-card'
import { redirectIfSignedIn } from '@/features/auth/guards'
import { AcceptForm } from '@/features/members/accept-form'
import { invitationQueryOptions } from '@/features/members/queries'
import { ApiError } from '@/lib/api'
import { errorMessage } from '@/lib/errors'
import { pageTitle } from '@/lib/page-title'
import { m } from '@/paraglide/messages.js'

const InvitePage = (): JSX.Element => {
  const navigate = useNavigate()
  const { invitationId } = Route.useParams()
  const invitation = useQuery(invitationQueryOptions(invitationId))

  if (invitation.isPending) {
    return (
      <AuthLayout>
        <LoadingCard />
      </AuthLayout>
    )
  }

  if (invitation.data) {
    return (
      <AuthLayout>
        <AuthForegroundCard
          title={m.invite_title({ community: invitation.data.communityName })}
          subtitle={m.invite_subtitle({ email: invitation.data.email })}
        >
          <AcceptForm
            invitationId={invitationId}
            email={invitation.data.email}
            onComplete={() => {
              void navigate({ to: '/', replace: true })
            }}
          />
        </AuthForegroundCard>
      </AuthLayout>
    )
  }

  const notFound =
    invitation.error instanceof ApiError &&
    invitation.error.code === 'INVITATION_NOT_FOUND'

  return (
    <AuthLayout>
      <AuthForegroundCard
        title={
          notFound ? m.invite_invalid_title() : errorMessage(invitation.error)
        }
        subtitle={notFound ? m.invite_invalid_subtitle() : undefined}
      >
        <Link to="/login" className="text-sm text-primary hover:underline">
          {m.invite_back()}
        </Link>
      </AuthForegroundCard>
    </AuthLayout>
  )
}

export const Route = createFileRoute('/invite/$invitationId')({
  beforeLoad: redirectIfSignedIn,
  component: InvitePage,
  head: () => {
    return { meta: [{ title: pageTitle(m.title_invite()) }] }
  },
})
