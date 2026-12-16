import { IconSelector } from '@tabler/icons-react'
import { createFileRoute, redirect } from '@tanstack/react-router'
import type { JSX } from 'react'
import { useState } from 'react'
import { z } from 'zod'
import { EmptyState } from '@/components/ui/empty-state'
import { TitleStrip } from '@/components/ui/title-strip'
import { canAnyInRoute, useAccess } from '@/features/auth/permissions'
import { LiveMap } from '@/features/map/live-map'
import { CommunityCrumb } from '@/features/servers/crumbs'
import { pageTitle } from '@/lib/page-title'
import { m } from '@/paraglide/messages.js'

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

  return (
    <div data-fill className="flex min-h-0 flex-1 flex-col">
      <TitleStrip
        title={m.nav_map()}
        crumbs={[<CommunityCrumb key="community" />, m.nav_map()]}
        actions={
          server && (
            <div className="relative">
              <select
                aria-label={m.map_server()}
                value={server.id}
                onChange={(event) => {
                  void navigate({
                    search: { server: event.target.value },
                    replace: true,
                  })
                }}
                className="h-[38px] w-full min-w-[140px] appearance-none rounded-lg border border-line-2 bg-raised pr-9 pl-3 text-[14.5px] font-medium text-fg transition-[border-color,box-shadow] duration-150 focus-visible:border-accent focus-visible:shadow-[0_0_0_3px_color-mix(in_srgb,var(--accent)_20%,transparent)] focus-visible:outline-none nav:min-w-[176px]"
              >
                {servers.map(({ id, name }) => {
                  return (
                    <option key={id} value={id}>
                      {name}
                    </option>
                  )
                })}
              </select>
              <IconSelector
                size={16}
                aria-hidden="true"
                className="pointer-events-none absolute top-1/2 right-3 -translate-y-1/2 text-dim"
              />
            </div>
          )
        }
      />
      {server ? (
        <LiveMap serverId={server.id} />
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
  }),
  component: MapPage,
  head: () => {
    return { meta: [{ title: pageTitle(m.nav_map()) }] }
  },
})
