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
import { DEATH_BY, HEAT_KINDS, HEAT_RANGES } from '@/features/map/heat'
import { Picker, ServerSelect } from '@/features/map/picker'
import { PlayerMap } from '@/features/map/player-map'
import { SPANS } from '@/features/map/timeline'
import { CommunityCrumb } from '@/features/servers/crumbs'
import { pageTitle } from '@/lib/page-title'
import { m } from '@/paraglide/messages.js'

const VIEWS = ['live', 'timeline', 'heat'] as const
const CHOICES_KEY = 'ormod.map'
// milliseconds, as far as a Date goes
const Moment = z.int().min(0).max(8e15).optional().catch(undefined)
const Day = z.iso.date().optional().catch(undefined)

const Search = z.object({
  server: z.string().optional().catch(undefined),
  // the heat map counts these, all of them when left out
  servers: z.array(z.string()).optional().catch(undefined),
  // no default, so a url without it can be told from one that chose Live
  view: z.enum(VIEWS).optional().catch(undefined),
  kind: z.enum(HEAT_KINDS).default('deaths').catch('deaths'),
  range: z.enum(HEAT_RANGES).default('24h').catch('24h'),
  start: Day,
  end: Day,
  player: z.string().optional().catch(undefined),
  stays: z.enum(['show', 'hide']).optional().catch(undefined),
  by: z.enum(DEATH_BY).optional().catch(undefined),
  from: Moment,
  span: z.enum(SPANS).default('1h').catch('1h'),
  at: Moment,
  bases: z.boolean().default(false).catch(false),
})
type Search = z.output<typeof Search>

// what a plain /map brings back
const Choices = Search.pick({
  server: true,
  servers: true,
  view: true,
  kind: true,
  range: true,
  start: true,
  end: true,
  stays: true,
})

const recall = (): z.output<typeof Choices> => {
  try {
    return Choices.parse(
      JSON.parse(localStorage.getItem(CHOICES_KEY) ?? '{}') as unknown
    )
  } catch {
    // unreadable, so start over
    return Choices.parse({})
  }
}

const remember = (next: Partial<Search>): void => {
  localStorage.setItem(
    CHOICES_KEY,
    JSON.stringify(Choices.parse({ ...recall(), ...next }))
  )
}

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

  const { range } = search
  const view = search.view ?? 'live'
  const steamId = search.player
  // one person is not a count of visitors
  const kind = steamId && search.kind === 'visitors' ? 'time' : search.kind
  const deaths = kind === 'deaths'
  const heat = view === 'heat'
  // sorted, the list moves with connection states and the url must not
  const picked = servers
    .flatMap(({ id }) => {
      return search.servers?.includes(id) ? [id] : []
    })
    .sort()
  const serverIds =
    picked.length > 0 && picked.length < servers.length ? picked : undefined
  // the bases shown are of a server the heat map counts
  const mapped =
    heat && serverIds && server && !serverIds.includes(server.id)
      ? serverIds[0]
      : server?.id

  // `kept` is what a later visit starts from
  const change = (
    next: Partial<Search>,
    kept: Partial<Search> = next,
    replace = true
  ): void => {
    remember({ view, ...kept })
    void navigate({
      search: (prev) => {
        // without a view and a player, a url counts as a plain /map
        return { ...prev, view, ...next }
      },
      replace,
    })
  }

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
                { id: 'timeline', label: m.map_view_timeline() },
                { id: 'heat', label: m.map_view_heat() },
              ]}
              value={view}
              onChange={(next) => {
                change({ view: next }, { view: next }, false)
              }}
              // the line under the open one sits on the strip's lower edge
              className="-mb-[22px] self-end max-nav:gap-4 border-transparent nav:-mt-4 nav:ml-3 nav:[&>button]:h-16"
            />
          )
        }
        actions={
          server &&
          (heat ? (
            <ServerSelect
              servers={servers}
              value={serverIds}
              onChange={(next) => {
                change({ servers: next })
              }}
            />
          ) : (
            <Picker
              label={m.map_server()}
              value={server.id}
              options={servers.map(({ id, name }) => {
                return { value: id, label: name }
              })}
              onChange={(next) => {
                change({ server: next })
              }}
              className="h-[38px] min-w-[140px] text-[14.5px] nav:min-w-[176px]"
            />
          ))
        }
      />
      {mapped ? (
        <PlayerMap
          serverId={mapped}
          filters={
            heat
              ? {
                  serverIds,
                  kind,
                  range,
                  start: search.start,
                  end: search.end,
                  steamId,
                  hideStays: search.stays
                    ? search.stays === 'hide'
                    : steamId === undefined,
                  by: deaths ? search.by : undefined,
                }
              : undefined
          }
          onFiltersChange={(next) => {
            const { steamId: player, hideStays, ...rest } = next
            const patch: Partial<Search> = {
              ...rest,
              // another kind has other causes
              ...('kind' in next && { by: undefined }),
              ...('steamId' in next && { player, stays: undefined }),
              ...(hideStays !== undefined && {
                stays: hideStays ? 'hide' : 'show',
              }),
            }
            const { stays, ...others } = patch
            // with one player picked the switch means something else
            change(patch, steamId || 'steamId' in next ? others : patch)
          }}
          past={
            view === 'timeline'
              ? { from: search.from, span: search.span, at: search.at }
              : undefined
          }
          onPastChange={(next) => {
            void navigate({
              search: (prev) => {
                return { ...prev, at: undefined, ...next }
              },
              replace: true,
            })
          }}
          steamId={steamId}
          servers={servers.length}
          basesFirst={search.bases}
        />
      ) : (
        <EmptyState className="px-5 nav:px-10">{m.map_no_servers()}</EmptyState>
      )}
    </div>
  )
}

export const Route = createFileRoute('/_app/map')({
  validateSearch: Search,
  beforeLoad: async ({ context, search }) => {
    if (!(await canAnyInRoute(context.queryClient, { server: ['read'] }))) {
      throw redirect({ to: '/' })
    }
    // a link to a player or a server says what to show
    if (!search.view && !search.player && !search.server) {
      const saved = recall()
      throw redirect({
        to: '/map',
        search: { ...saved, view: saved.view ?? 'live' },
        replace: true,
      })
    }
  },
  search: {
    middlewares: [
      stripSearchParams({
        kind: 'deaths',
        range: '24h',
        span: '1h',
        bases: false,
      }),
    ],
  },
  component: MapPage,
  head: () => {
    return { meta: [{ title: pageTitle(m.nav_map()) }] }
  },
})
