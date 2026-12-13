import { useQuery } from '@tanstack/react-query'
import {
  createFileRoute,
  redirect,
  stripSearchParams,
} from '@tanstack/react-router'
import type { JSX } from 'react'
import { z } from 'zod'
import { Tabs } from '@/components/ui/tabs'
import { TitleStrip } from '@/components/ui/title-strip'
import { canInRoute, useCan } from '@/features/auth/permissions'
import { activeRoleQueryOptions } from '@/features/auth/queries'
import { SchedulesTab } from '@/features/automation/schedules-tab'
import { WebhooksTab } from '@/features/automation/webhooks-tab'
import { CommunityCrumb } from '@/features/servers/crumbs'
import { pageTitle } from '@/lib/page-title'
import { m } from '@/paraglide/messages.js'

const Page = (): JSX.Element => {
  const { tab } = Route.useSearch()
  const navigate = Route.useNavigate()
  const canWebhooks = useCan({ webhook: ['read'] })
  const { data: role } = useQuery(activeRoleQueryOptions)
  // a member has no webhook permission, so the tab and its URL fall away
  const active = canWebhooks ? tab : 'schedules'
  const tabs = [
    ...(canWebhooks
      ? [{ id: 'webhooks' as const, label: m.automation_tab_webhooks() }]
      : []),
    { id: 'schedules' as const, label: m.automation_tab_schedules() },
  ]

  return (
    <>
      <TitleStrip
        title={m.nav_automation()}
        crumbs={[<CommunityCrumb key="community" />, m.nav_automation()]}
      />
      <div className="space-y-4 px-5 pt-4 pb-12 nav:px-10">
        {role && (
          <>
            <Tabs
              label={m.nav_automation()}
              tabs={tabs}
              value={active}
              onChange={(next) => {
                void navigate({
                  search: { tab: next },
                  resetScroll: false,
                })
              }}
            />
            {active === 'webhooks' ? <WebhooksTab /> : <SchedulesTab />}
          </>
        )}
      </div>
    </>
  )
}

export const Route = createFileRoute('/_app/automation')({
  validateSearch: z.object({
    tab: z
      .enum(['webhooks', 'schedules'])
      .default('webhooks')
      .catch('webhooks'),
  }),
  search: { middlewares: [stripSearchParams({ tab: 'webhooks' })] },
  beforeLoad: async ({ context }) => {
    if (!(await canInRoute(context.queryClient, { schedule: ['read'] }))) {
      throw redirect({ to: '/' })
    }
  },
  component: Page,
  head: () => {
    return { meta: [{ title: pageTitle(m.nav_automation()) }] }
  },
})
