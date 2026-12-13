import { createFileRoute, stripSearchParams } from '@tanstack/react-router'
import type { JSX } from 'react'
import { useCallback } from 'react'
import { z } from 'zod'
import { Tabs } from '@/components/ui/tabs'
import { TitleStrip } from '@/components/ui/title-strip'
import { serverCrumbs } from '@/features/servers/crumbs'
import { GapNotice, LogFiltersBar } from '@/features/servers/logs/filters'
import { useLogStream } from '@/features/servers/logs/live'
import { NewRows } from '@/features/servers/logs/new-rows'
import type { LogFilters, LogTab } from '@/features/servers/logs/queries'
import { AUDIT_KINDS, LOG_TABS } from '@/features/servers/logs/queries'
import {
  AnticheatLog,
  ChatLog,
  DeathsLog,
  EventsLog,
  GapsLog,
  TimelineLog,
} from '@/features/servers/logs/tables'
import { pageTitle } from '@/lib/page-title'
import { m } from '@/paraglide/messages.js'

const TAB_LABEL = {
  chat: m.logs_tab_chat,
  deaths: m.logs_tab_deaths,
  anticheat: m.logs_tab_anticheat,
  events: m.logs_tab_events,
  timeline: m.logs_tab_timeline,
  gaps: m.logs_tab_gaps,
} satisfies Record<LogTab, () => string>

const LOGS = {
  chat: ChatLog,
  deaths: DeathsLog,
  anticheat: AnticheatLog,
  events: EventsLog,
  timeline: TimelineLog,
  gaps: GapsLog,
} satisfies Record<LogTab, typeof ChatLog>

const Page = (): JSX.Element => {
  const { serverId } = Route.useParams()
  const { tab, steamId, q, kind } = Route.useSearch()
  const navigate = Route.useNavigate()
  const filters: LogFilters = { steamId, q, kind }
  useLogStream(serverId)
  const setFilters = useCallback(
    (next: Partial<LogFilters>): void => {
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
  const List = LOGS[tab]

  return (
    <>
      <TitleStrip
        title={m.nav_server_logs()}
        crumbs={serverCrumbs(serverId, m.nav_server_logs())}
      />
      <div className="space-y-4 px-5 pt-4 pb-12 nav:px-10">
        <Tabs
          label={m.nav_server_logs()}
          value={tab}
          tabs={LOG_TABS.map((id) => {
            return { id, label: TAB_LABEL[id]() }
          })}
          onChange={(next) => {
            void navigate({
              search: (prev) => {
                return { ...prev, tab: next }
              },
              resetScroll: false,
            })
          }}
        />
        {tab !== 'gaps' && <GapNotice serverId={serverId} />}
        <LogFiltersBar tab={tab} filters={filters} onChange={setFilters} />
        <NewRows serverId={serverId} tab={tab} filters={filters}>
          <List serverId={serverId} filters={filters} />
        </NewRows>
      </div>
    </>
  )
}

export const Route = createFileRoute('/_app/servers/$serverId/logs')({
  validateSearch: z.object({
    tab: z.enum(LOG_TABS).default('chat').catch('chat'),
    steamId: z
      .string()
      .regex(/^\d{17}$/)
      .optional()
      .catch(undefined),
    q: z.coerce.string().default('').catch(''),
    kind: z.enum(AUDIT_KINDS).optional().catch(undefined),
  }),
  search: { middlewares: [stripSearchParams({ tab: 'chat', q: '' })] },
  component: Page,
  head: () => {
    return { meta: [{ title: pageTitle(m.nav_server_logs()) }] }
  },
})
