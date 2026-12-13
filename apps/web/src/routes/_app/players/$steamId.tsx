import { useQuery, useSuspenseQuery } from '@tanstack/react-query'
import {
  createFileRoute,
  Link,
  notFound,
  redirect,
} from '@tanstack/react-router'
import type { JSX } from 'react'
import { useState } from 'react'
import { Chip } from '@/components/ui/chip'
import { StateDot } from '@/components/ui/state-dot'
import { TitleStrip } from '@/components/ui/title-strip'
import { canAnyInRoute, useAccess } from '@/features/auth/permissions'
import type { ProfileAction } from '@/features/players/player-actions'
import { ActiveBans } from '@/features/players/profile/active-bans'
import { Activity } from '@/features/players/profile/activity'
import { FlagList } from '@/features/players/profile/flag-list'
import { Ips, Names, Sessions } from '@/features/players/profile/history'
import { Identity } from '@/features/players/profile/identity'
import { Notes } from '@/features/players/profile/notes'
import { ProfileActions } from '@/features/players/profile/profile-actions'
import { SnapshotsSection } from '@/features/players/profile/snapshots'
import { WatchInfo } from '@/features/players/profile/watch-info'
import {
  playerQueryOptions,
  watchQueryOptions,
} from '@/features/players/queries'
import { CommunityCrumb } from '@/features/servers/crumbs'
import { ApiError } from '@/lib/api'
import { pageTitle } from '@/lib/page-title'
import { m } from '@/paraglide/messages.js'

const PlayerPage = (): JSX.Element => {
  const { steamId } = Route.useParams()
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
          profile.online && (
            <Chip className="max-w-full min-w-0 bg-shade/40">
              <StateDot tone="ok" label={m.players_online()} live />
              {session && (
                <span className="min-w-0 truncate text-muted">
                  {session.serverName}
                </span>
              )}
            </Chip>
          )
        }
        actions={
          <ProfileActions
            profile={profile}
            serverId={commandServerId}
            watch={watch ?? undefined}
            action={action}
            onAction={setAction}
          />
        }
      />
      <div className="grid content-start gap-x-12 gap-y-10 px-5 pt-6 pb-12 nav:px-10 xl:grid-cols-[minmax(0,1fr)_minmax(340px,400px)] xl:grid-rows-[auto_1fr]">
        <div className="min-w-0 space-y-10 xl:col-start-1 xl:row-span-2 xl:row-start-1">
          <FlagList profile={profile} watch={watch} />
          <Notes steamId={steamId} />
          <SnapshotsSection steamId={steamId} serverId={session?.serverId} />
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
    </>
  )
}

export const Route = createFileRoute('/_app/players/$steamId')({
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
