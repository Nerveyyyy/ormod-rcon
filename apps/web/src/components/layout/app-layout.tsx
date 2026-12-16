import { useQuery, useQueryClient } from '@tanstack/react-query'
import { useNavigate, useParams, useRouterState } from '@tanstack/react-router'
import type { JSX, ReactNode } from 'react'
import { toast } from 'sonner'
import { DashboardShell } from '@/components/layout/dashboard-shell'
import type { SidebarServer } from '@/components/layout/sidebar'
import { NAV, Sidebar } from '@/components/layout/sidebar'
import { StateDot } from '@/components/ui/state-dot'
import { useCan } from '@/features/auth/permissions'
import { useSignOut } from '@/features/auth/queries'
import { endSession } from '@/features/auth/session'
import { ViewOnlyBanner } from '@/features/auth/view-only-banner'
import { communityQueryOptions } from '@/features/community/queries'
import { STATE_LABEL, STATE_TONE } from '@/features/servers/connection-state'
import {
  serverState,
  useAllServers,
  useLiveStates,
} from '@/features/servers/order'
import { liveQueryOptions } from '@/features/servers/queries'
import { SERVER_NAV } from '@/features/servers/server-bar'
import { useServerStatuses } from '@/features/servers/use-server-stream'
import { errorMessage } from '@/lib/errors'
import { m } from '@/paraglide/messages.js'

const PAGES = new Map<string, () => string>([
  ...NAV.map((item) => {
    return [item.to, item.label] as const
  }),
  ...SERVER_NAV.map((item) => {
    return [item.to, item.label] as const
  }),
  ['/account', m.common_account],
  ['/servers/new', m.servers_new_title],
  ['/players/$steamId', m.nav_players],
])

interface Props {
  children: ReactNode
}

export const AppLayout = ({ children }: Props): JSX.Element => {
  const signOut = useSignOut()
  const navigate = useNavigate()
  const queryClient = useQueryClient()
  useServerStatuses()

  const { data: community } = useQuery(communityQueryOptions)
  const servers = useAllServers()
  const states = useLiveStates()
  // a slice of the live cache, so a tick re-renders only when a count moves
  const { data: online } = useQuery({
    ...liveQueryOptions,
    select: (live) => {
      return Object.fromEntries(
        Object.entries(live).map(([id, { info }]) => {
          return [id, info?.players]
        })
      )
    },
  })
  const canAddServer = useCan({ server: ['create'] })
  const { serverId } = useParams({ strict: false })
  const fullPath = useRouterState({
    select: (state) => {
      const path = state.matches.at(-1)?.fullPath ?? '/'
      return path.length > 1 ? path.replace(/\/$/, '') : path
    },
  })

  const sidebarServers = servers.map((server): SidebarServer => {
    const state = serverState(server, states)
    return {
      id: server.id,
      disabled: state === 'disabled',
      name: server.name,
      tone: STATE_TONE[state],
      stateLabel: STATE_LABEL[state](),
      online: state === 'online' ? online[server.id] : undefined,
    }
  })
  const current = sidebarServers.find((server) => {
    return server.id === serverId
  })
  const page = PAGES.get(fullPath)?.()
  const serverPage = SERVER_NAV.find((item) => {
    return item.to === fullPath
  })?.to

  return (
    <DashboardShell
      scope={
        <>
          {current ? (
            <>
              <StateDot
                tone={current.tone}
                label={current.stateLabel}
                hideLabel
              />
              <span className="truncate font-medium text-fg">
                {current.name}
              </span>
            </>
          ) : (
            <span className="truncate font-medium text-fg">
              {community?.name ?? m.common_brand()}
            </span>
          )}
          {page && (
            <>
              <span aria-hidden="true" className="text-dim">
                /
              </span>
              <span className="truncate text-muted">{page}</span>
            </>
          )}
        </>
      }
      sidebar={
        <Sidebar
          community={community}
          servers={sidebarServers}
          currentServerId={current?.id}
          serverPage={serverPage}
          canAddServer={canAddServer}
          signingOut={signOut.isPending}
          onSignOut={() => {
            signOut.mutate(undefined, {
              onSuccess: () => {
                void endSession(navigate, queryClient)
              },
              onError: (error) => {
                toast.error(errorMessage(error))
              },
            })
          }}
        />
      }
    >
      <ViewOnlyBanner />
      {children}
    </DashboardShell>
  )
}
