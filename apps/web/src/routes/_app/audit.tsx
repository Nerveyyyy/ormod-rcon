import { useInfiniteQuery, useQuery } from '@tanstack/react-query'
import { createFileRoute, redirect } from '@tanstack/react-router'
import type { JSX } from 'react'
import { useCallback } from 'react'
import { z } from 'zod'
import { TitleStrip } from '@/components/ui/title-strip'
import { AuditTable } from '@/features/audit/audit-table'
import { AuditFiltersBar } from '@/features/audit/filters'
import type { AuditFilters } from '@/features/audit/queries'
import { auditQueryOptions } from '@/features/audit/queries'
import { canAnyInRoute } from '@/features/auth/permissions'
import { CommunityCrumb } from '@/features/servers/crumbs'
import { allServersQueryOptions } from '@/features/servers/queries'
import { pageTitle } from '@/lib/page-title'
import { m } from '@/paraglide/messages.js'

const Page = (): JSX.Element => {
  const { serverId, actorId, action } = Route.useSearch()
  const navigate = Route.useNavigate()
  const filters: AuditFilters = { serverId, actorId, action }
  const query = useInfiniteQuery(auditQueryOptions(filters))
  const { data: servers = [] } = useQuery(allServersQueryOptions)
  const rows =
    query.data?.pages.flatMap((page) => {
      return page.items
    }) ?? []
  const onChange = useCallback(
    (next: Partial<AuditFilters>): void => {
      void navigate({
        search: (prev) => {
          return { ...prev, ...next }
        },
        replace: true,
        resetScroll: false,
      })
    },
    [navigate]
  )

  return (
    <>
      <TitleStrip
        title={m.nav_audit()}
        crumbs={[<CommunityCrumb key="community" />, m.nav_audit()]}
      />
      <div className="space-y-4 px-5 pt-4 pb-12 nav:px-10">
        <AuditFiltersBar
          filters={filters}
          servers={servers}
          rows={rows}
          onChange={onChange}
        />
        <AuditTable query={query} servers={servers} />
      </div>
    </>
  )
}

export const Route = createFileRoute('/_app/audit')({
  beforeLoad: async ({ context }) => {
    if (!(await canAnyInRoute(context.queryClient, { server: ['read'] }))) {
      throw redirect({ to: '/' })
    }
  },
  validateSearch: z.object({
    serverId: z.string().optional().catch(undefined),
    actorId: z.string().optional().catch(undefined),
    action: z.string().optional().catch(undefined),
  }),
  component: Page,
  head: () => {
    return { meta: [{ title: pageTitle(m.nav_audit()) }] }
  },
})
