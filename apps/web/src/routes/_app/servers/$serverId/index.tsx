import {
  IconClock,
  IconCloud,
  IconDeviceGamepad2,
  IconSun,
  IconTag,
  IconUsers,
} from '@tabler/icons-react'
import { useSuspenseQuery } from '@tanstack/react-query'
import {
  createFileRoute,
  Link,
  stripSearchParams,
} from '@tanstack/react-router'
import type { JSX } from 'react'
import { z } from 'zod'
import { Chip } from '@/components/ui/chip'
import { StateDot } from '@/components/ui/state-dot'
import { MetaItem, TitleStrip } from '@/components/ui/title-strip'
import { useCan } from '@/features/auth/permissions'
import { STATE_LABEL, STATE_TONE } from '@/features/servers/connection-state'
import { CommunityCrumb, ServerCrumb } from '@/features/servers/crumbs'
import { OnlinePlayers } from '@/features/servers/overview/online-players'
import type { Range } from '@/features/servers/overview/performance'
import { Performance, RANGES } from '@/features/servers/overview/performance'
import { ServerActions } from '@/features/servers/overview/server-actions'
import { weatherLabel } from '@/features/servers/overview/server-dialogs'
import { serverQueryOptions } from '@/features/servers/queries'
import { stripRichText } from '@/features/servers/rich-text'
import { useServerStream } from '@/features/servers/use-server-stream'
import { pageTitle } from '@/lib/page-title'
import { duration } from '@/lib/time'
import { m } from '@/paraglide/messages.js'

const OverviewPage = (): JSX.Element => {
  const { serverId } = Route.useParams()
  const { range } = Route.useSearch()
  const navigate = Route.useNavigate()
  const { data: server } = useSuspenseQuery(serverQueryOptions(serverId))
  const info = useServerStream(serverId)
  const state = server.status.state
  const connected = state === 'online'
  const canUpdate = useCan({ server: ['update'] })
  const reported = server.reportedName && stripRichText(server.reportedName)
  const reportedName = reported &&
    reported.toLowerCase() !== server.name.trim().toLowerCase() && (
      <span
        title={m.overview_meta_reported()}
        className="inline-flex min-w-0 items-start gap-1.5 text-muted"
      >
        <IconDeviceGamepad2
          size={16}
          aria-hidden="true"
          className="mt-[3px] shrink-0"
        />
        <span className="[overflow-wrap:anywhere]">{reported}</span>
      </span>
    )

  let meta: JSX.Element
  if (info) {
    meta = (
      <>
        {reportedName}
        <MetaItem icon={IconTag}>{info.version}</MetaItem>
        <MetaItem icon={IconUsers}>
          {m.overview_meta_players({
            players: info.players,
            max: info.maxPlayers,
          })}
        </MetaItem>
        <MetaItem icon={IconSun}>
          {m.overview_meta_day({ day: info.day })}
        </MetaItem>
        <MetaItem icon={IconCloud}>{weatherLabel(info.weather)}</MetaItem>
        <MetaItem icon={IconClock}>
          {m.overview_meta_uptime({ uptime: duration(info.uptimeMs) })}
        </MetaItem>
      </>
    )
  } else if (state === 'disabled') {
    meta = (
      <>
        {reportedName}
        <span className="text-muted">{m.overview_disabled()}</span>
        {canUpdate && (
          <Link
            to="/servers/$serverId/settings"
            params={{ serverId }}
            search={{ tab: 'connection' }}
            className="text-fg underline underline-offset-4"
          >
            {m.overview_enable_link()}
          </Link>
        )}
      </>
    )
  } else {
    meta = (
      <>
        {reportedName}
        <span className="text-muted">
          {connected
            ? m.overview_waiting()
            : (server.status.lastError ?? m.overview_offline())}
        </span>
      </>
    )
  }

  return (
    <>
      <TitleStrip
        size="large"
        title={server.name}
        crumbs={[
          <CommunityCrumb key="community" />,
          <ServerCrumb key="server" serverId={serverId} link={false} />,
        ]}
        chip={
          <Chip className="bg-shade/40">
            <StateDot
              tone={STATE_TONE[state]}
              label={STATE_LABEL[state]()}
              live={connected}
            />
          </Chip>
        }
        actions={
          connected && (
            <ServerActions
              serverId={serverId}
              serverName={server.name}
              weather={info?.weather}
            />
          )
        }
        meta={meta}
      />
      <div className="grid gap-x-12 gap-y-10 px-5 pt-6 pb-12 nav:px-10 xl:grid-cols-[minmax(0,1fr)_minmax(320px,380px)]">
        <OnlinePlayers serverId={serverId} connected={connected} />
        <Performance
          serverId={serverId}
          info={info}
          connected={connected}
          range={range}
          onRangeChange={(next) => {
            void navigate({ search: { range: next }, replace: true })
          }}
        />
      </div>
    </>
  )
}

const RANGE_KEYS = Object.keys(RANGES) as [Range, ...Range[]]

export const Route = createFileRoute('/_app/servers/$serverId/')({
  validateSearch: z.object({
    range: z.enum(RANGE_KEYS).default('1h').catch('1h'),
  }),
  search: { middlewares: [stripSearchParams({ range: '1h' })] },
  component: OverviewPage,
  head: () => {
    return { meta: [{ title: pageTitle(m.nav_server_overview()) }] }
  },
})
