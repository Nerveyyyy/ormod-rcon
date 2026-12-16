import { useQuery } from '@tanstack/react-query'
import { createFileRoute } from '@tanstack/react-router'
import type { JSX } from 'react'
import { EmptyState } from '@/components/ui/empty-state'
import { FormError } from '@/components/ui/form-error'
import { TitleStrip } from '@/components/ui/title-strip'
import { useCan } from '@/features/auth/permissions'
import { CommunityForm } from '@/features/community/community-form'
import { communityQueryOptions } from '@/features/community/queries'
import { MapsSection } from '@/features/map/maps-section'
import { CommunityCrumb } from '@/features/servers/crumbs'
import { errorMessage } from '@/lib/errors'
import { pageTitle } from '@/lib/page-title'
import { m } from '@/paraglide/messages.js'

const Page = (): JSX.Element => {
  const community = useQuery(communityQueryOptions)
  const canEdit = useCan({ community: ['update'] })
  const canEditIdentity = useCan({ organization: ['update'] })

  return (
    <>
      <TitleStrip
        title={m.nav_settings()}
        crumbs={[<CommunityCrumb key="community" />, m.nav_settings()]}
      />
      <div className="px-5 pt-4 pb-28 nav:px-10">
        {community.error && (
          <FormError>{errorMessage(community.error)}</FormError>
        )}
        {!community.data && !community.error && (
          <EmptyState>{m.common_loading()}</EmptyState>
        )}
        {community.data && (
          <>
            {!canEdit && (
              <EmptyState className="pt-0">
                {m.communitysettings_readonly()}
              </EmptyState>
            )}
            <CommunityForm
              community={community.data}
              canEdit={canEdit}
              canEditIdentity={canEdit && canEditIdentity}
            />
            {canEdit && <MapsSection />}
          </>
        )}
      </div>
    </>
  )
}

export const Route = createFileRoute('/_app/settings')({
  component: Page,
  head: () => {
    return { meta: [{ title: pageTitle(m.nav_settings()) }] }
  },
})
