import {
  createFileRoute,
  redirect,
  stripSearchParams,
} from '@tanstack/react-router'
import type { JSX } from 'react'
import { useState } from 'react'
import { z } from 'zod'
import { EmptyState } from '@/components/ui/empty-state'
import { Tabs } from '@/components/ui/tabs'
import { TitleStrip } from '@/components/ui/title-strip'
import { canAnyInRoute, useAccess } from '@/features/auth/permissions'
import { HEAT_KINDS, HEAT_RANGES } from '@/features/map/heat'
import { Picker } from '@/features/map/picker'
import { PlayerMap } from '@/features/map/player-map'
import { CommunityCrumb } from '@/features/servers/crumbs'
import { pageTitle } from '@/lib/page-title'
import { m } from '@/paraglide/messages.js'

const VIEWS = ['live', 'heat'] as const
const ALL = 'all'

const MapPage = (): JSX.Element => {
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const servers = useAccess().serversWhere({ server: ['read'] })
  // kept, so a server that comes online later does not swap the map
  const [first] = useState(servers[0]?.id)
  const server =
    servers.find(({ id }) => {
      return id === search.server
    }) ??
    servers.find(({ id }) => {
      return id === first
    }) ??
    servers[0]

  const { view, kind, range } = search
  const heat = view === 'heat'
  // only the heat map adds servers up
  const all = heat && search.server === ALL
  const options = servers.map(({ id, name }) => {
    return { value: id, label: name }
  })
  if (heat) options.unshift({ value: ALL, label: m.map_server_all() })

  return (
    <div data-fill className="flex min-h-0 flex-1 flex-col">
      <TitleStrip
        title={m.nav_map()}
        crumbs={[<CommunityCrumb key="community" />, m.nav_map()]}
        chip={
          server && (
            <Tabs
              label={m.nav_map()}
              tabs={[
                { id: 'live', label: m.map_view_live() },
                { id: 'heat', label: m.map_view_heat() },
              ]}
              value={view}
              onChange={(next) => {
                void navigate({
                  search: (prev) => {
                    return { ...prev, view: next }
                  },
                })
              }}
              // the line under the open one sits on the strip's lower edge
              className="-mb-[22px] self-end border-transparent nav:-mt-4 nav:ml-3 nav:[&>button]:h-16"
            />
          )
        }
        actions={
          server && (
            <Picker
              label={m.map_server()}
              value={all ? ALL : server.id}
              options={options}
              onChange={(next) => {
                void navigate({
                  search: (prev) => {
                    return { ...prev, server: next }
                  },
                  replace: true,
                })
              }}
              className="h-[38px] min-w-[140px] text-[14.5px] nav:min-w-[176px]"
            />
          )
        }
      />
      {server ? (
        <PlayerMap
          serverId={server.id}
          filters={
            heat
              ? { serverId: all ? undefined : server.id, kind, range }
              : undefined
          }
          onFiltersChange={(next) => {
            void navigate({
              search: (prev) => {
                return { ...prev, ...next }
              },
              replace: true,
            })
          }}
          servers={servers.length}
        />
      ) : (
        <EmptyState className="px-5 nav:px-10">{m.map_no_servers()}</EmptyState>
      )}
    </div>
  )
}

export const Route = createFileRoute('/_app/map')({
  beforeLoad: async ({ context }) => {
    if (!(await canAnyInRoute(context.queryClient, { server: ['read'] }))) {
      throw redirect({ to: '/' })
    }
  },
  validateSearch: z.object({
    server: z.string().optional().catch(undefined),
    view: z.enum(VIEWS).default('live').catch('live'),
    kind: z.enum(HEAT_KINDS).default('deaths').catch('deaths'),
    range: z.enum(HEAT_RANGES).default('24h').catch('24h'),
  }),
  search: {
    middlewares: [
      stripSearchParams({ view: 'live', kind: 'deaths', range: '24h' }),
    ],
  },
  component: MapPage,
  head: () => {
    return { meta: [{ title: pageTitle(m.nav_map()) }] }
  },
})
