import { IconBrandSteam, IconTimeline } from '@tabler/icons-react'
import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import {
  createFileRoute,
  Link,
  notFound,
  redirect,
  stripSearchParams,
  useNavigate,
} from '@tanstack/react-router'
import type { JSX } from 'react'
import { useState } from 'react'
import { z } from 'zod'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { EmptyState } from '@/components/ui/empty-state'
import { StateDot } from '@/components/ui/state-dot'
import { Tabs } from '@/components/ui/tabs'
import { TitleStrip } from '@/components/ui/title-strip'
import { canAnyInRoute, useAccess } from '@/features/auth/permissions'
import { SPAN_MS } from '@/features/map/timeline'
import type { ProfileAction } from '@/features/players/player-actions'
import { ActiveBans } from '@/features/players/profile/active-bans'
import { Activity } from '@/features/players/profile/activity'
import { BasesTab } from '@/features/players/profile/bases'
import { CombatLogTab } from '@/features/players/profile/combat-log'
import { FlagList } from '@/features/players/profile/flag-list'
import { Ips, Names, Sessions } from '@/features/players/profile/history'
import { Identity } from '@/features/players/profile/identity'
import { InventoryTab } from '@/features/players/profile/inventory'
import { MutedChip } from '@/features/players/profile/muted-chip'
import { Notes } from '@/features/players/profile/notes'
import { ProfileActions } from '@/features/players/profile/profile-actions'
import { RightNow } from '@/features/players/profile/right-now'
import { useSnapshotScope } from '@/features/players/profile/snapshots'
import { TeamTab } from '@/features/players/profile/team'
import { WatchInfo } from '@/features/players/profile/watch-info'
import {
  playerQueryOptions,
  watchQueryOptions,
} from '@/features/players/queries'
import { CommunityCrumb } from '@/features/servers/crumbs'
import { ApiError } from '@/lib/api'
import { pageTitle } from '@/lib/page-title'
import { m } from '@/paraglide/messages.js'

const TABS = ['overview', 'inventory', 'combat', 'team', 'bases'] as const

const TAB_LABEL = {
  overview: m.players_tab_overview,
  inventory: m.players_tab_inventory,
  combat: m.players_tab_combat,
  team: m.players_tab_team,
  bases: m.players_tab_bases,
} satisfies Record<(typeof TABS)[number], () => string>

const PlayerPage = (): JSX.Element => {
  const { steamId } = Route.useParams()
  const { tab } = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const { data: profile } = useSuspenseQuery(playerQueryOptions(steamId))
  const watched = profile.flags.includes('watched')
  const { data: watch } = useQuery({
    ...watchQueryOptions(steamId),
    enabled: watched,
  })
  const access = useAccess()
  const [action, setAction] = useState<ProfileAction | null>(null)
  const session = profile.sessions.find((item) => {
    return item.leftAt === null
  })
  const commandServerId = profile.onlineServerIds.find((id) => {
    return access.can(id, { server: ['operate'] })
  })
  const scope = useSnapshotScope(profile)
  // the commands run on that one server, so they go with its snapshots only
  const operable =
    commandServerId !== undefined && commandServerId === scope?.serverId
  const leftAt = profile.sessions.find((item) => {
    return item.serverId === scope?.serverId
  })?.leftAt
  const noServer = <EmptyState>{m.players_snapshot_no_server()}</EmptyState>

  return (
    <>
      <TitleStrip
        title={profile.name}
        crumbs={[
          <CommunityCrumb key="community" />,
          <Link key="players" to="/players">
            {m.nav_players()}
          </Link>,
          <span key="player" className="truncate">
            {profile.name}
          </span>,
        ]}
        chip={
          <>
            {profile.online && (
              <Chip className="max-w-full min-w-0 bg-shade/40">
                <StateDot tone="ok" label={m.players_online()} live />
                {session && (
                  <span className="min-w-0 truncate text-muted">
                    {session.serverName}
                  </span>
                )}
              </Chip>
            )}
            <MutedChip steamId={steamId} />
          </>
        }
        actions={
          <>
            {scope && (
              <Button asChild className="max-nav:w-10 max-nav:px-0">
                <Link
                  to="/map"
                  search={{
                    view: 'timeline',
                    server: scope.serverId,
                    player: steamId,
                    // the last hour before they left
                    from: leftAt
                      ? Date.parse(leftAt) - SPAN_MS['1h']
                      : undefined,
                  }}
                  title={m.map_timeline_open()}
                >
                  <IconTimeline aria-hidden="true" />
                  <span className="max-nav:sr-only">
                    {m.map_view_timeline()}
                  </span>
                </Link>
              </Button>
            )}
            <Button asChild className="max-nav:w-10 max-nav:px-0">
              <a
                href={`https://steamcommunity.com/profiles/${steamId}`}
                target="_blank"
                rel="noreferrer"
                title={m.players_steam_title()}
              >
                <IconBrandSteam aria-hidden="true" />
                <span className="max-nav:sr-only">
                  {m.players_steam_title()}
                </span>
              </a>
            </Button>
            <ProfileActions
              profile={profile}
              serverId={commandServerId}
              watch={watch ?? undefined}
              action={action}
              onAction={setAction}
            />
          </>
        }
      />
      <div className="space-y-6 px-5 pt-3 pb-12 nav:px-10">
        <Tabs
          label={m.players_tabs_label()}
          value={tab}
          tabs={TABS.map((id) => {
            return { id, label: TAB_LABEL[id]() }
          })}
          onChange={(next) => {
            void navigate({
              search: { tab: next },
              resetScroll: false,
              replace: true,
            })
          }}
        />
        {tab === 'overview' && (
          <div className="grid content-start gap-x-12 gap-y-10 xl:grid-cols-[minmax(0,1fr)_minmax(340px,400px)] xl:grid-rows-[auto_1fr]">
            <div className="min-w-0 space-y-10 xl:col-start-1 xl:row-span-2 xl:row-start-1">
              <FlagList profile={profile} watch={watch} />
              {scope && (
                <RightNow
                  key={scope.serverId}
                  scope={scope}
                  onTeleport={
                    operable
                      ? () => {
                          setAction('teleport')
                        }
                      : undefined
                  }
                  onUnstick={
                    operable
                      ? () => {
                          setAction('unstick')
                        }
                      : undefined
                  }
                />
              )}
              <Notes steamId={steamId} />
              <Activity profile={profile} />
              <Sessions profile={profile} />
            </div>
            <div className="min-w-0 space-y-10 xl:col-start-2 xl:row-start-1">
              <Identity profile={profile} />
              {watch && (
                <WatchInfo
                  watch={watch}
                  onEdit={
                    access.canEvery(watch.serverIds, { server: ['operate'] })
                      ? () => {
                          setAction('watch')
                        }
                      : undefined
                  }
                />
              )}
              <ActiveBans profile={profile} />
            </div>
            <div className="min-w-0 space-y-10 xl:col-start-2 xl:row-start-2">
              <Names profile={profile} />
              <Ips profile={profile} />
            </div>
          </div>
        )}
        {tab === 'inventory' &&
          (scope ? (
            <InventoryTab key={scope.serverId} scope={scope} />
          ) : (
            noServer
          ))}
        {tab === 'combat' &&
          (scope ? (
            <CombatLogTab key={scope.serverId} scope={scope} />
          ) : (
            noServer
          ))}
        {tab === 'team' &&
          (scope ? <TeamTab key={scope.serverId} scope={scope} /> : noServer)}
        {tab === 'bases' && <BasesTab steamId={steamId} />}
      </div>
    </>
  )
}

export const Route = createFileRoute('/_app/players/$steamId')({
  validateSearch: z.object({
    tab: z.enum(TABS).default('overview').catch('overview'),
  }),
  search: { middlewares: [stripSearchParams({ tab: 'overview' })] },
  beforeLoad: async ({ context }) => {
    if (!(await canAnyInRoute(context.queryClient, { player: ['read'] }))) {
      throw redirect({ to: '/' })
    }
  },
  loader: async ({ context, params }) => {
    try {
      const profile = await context.queryClient.ensureQueryData(
        playerQueryOptions(params.steamId)
      )
      return { name: profile.name }
    } catch (error) {
      if (error instanceof ApiError && error.statusCode === 404) {
        throw notFound()
      }
      throw error
    }
  },
  component: PlayerPage,
  head: ({ loaderData }) => {
    return {
      meta: [
        { title: pageTitle(loaderData?.name ?? m.players_player_title()) },
      ],
    }
  },
})
