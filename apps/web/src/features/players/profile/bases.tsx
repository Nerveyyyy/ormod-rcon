import { useInfiniteQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import type { JSX } from 'react'
import { useMemo } from 'react'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { EmptyState } from '@/components/ui/empty-state'
import { FormError } from '@/components/ui/form-error'
import { DROP, TABLE, TD, TH, TR } from '@/components/ui/table'
import { When } from '@/components/ui/when'
import { useAllServers } from '@/features/servers/order'
import { errorMessage } from '@/lib/errors'
import { cn } from '@/lib/utils'
import { m } from '@/paraglide/messages.js'
import type { PlayerBase } from '../queries'
import { basesQueryOptions } from '../queries'

const REASON = {
  cleared: m.players_bases_reason_cleared,
  destroyed: m.players_bases_reason_destroyed,
  missing: m.players_bases_reason_missing,
} satisfies Record<NonNullable<PlayerBase['clearReason']>, () => string>

interface BaseCardProps {
  base: PlayerBase
  serverName: string
  steamId: string
}

const BaseCard = ({
  base,
  serverName,
  steamId,
}: BaseCardProps): JSX.Element => {
  return (
    <div className="pt-6">
      <div className="flex flex-wrap items-baseline gap-x-4 gap-y-1 border-b border-line-2 pb-2 text-[13.5px] text-muted">
        <span className="text-[14.5px] font-semibold text-fg">
          {serverName}
        </span>
        <span className="tabular-nums">
          {m.players_bases_position({
            x: Math.round(base.x),
            y: Math.round(base.y),
            z: Math.round(base.z),
          })}
        </span>
        {base.poi && <Chip>{m.players_bases_poi()}</Chip>}
        {base.active !== null && (
          <span>
            {base.active
              ? m.players_bases_active()
              : m.players_bases_inactive()}
          </span>
        )}
        {base.teamAllowed && <span>{m.players_bases_team_allowed()}</span>}
        {!base.clearedAt && (
          <Link
            to="/map"
            search={{ server: base.serverId, bases: true, player: steamId }}
            className="font-medium text-fg underline underline-offset-4"
          >
            {m.players_bases_on_map()}
          </Link>
        )}
        {base.clearedAt && base.clearReason && (
          <span className="font-medium text-bad">
            {REASON[base.clearReason]()} <When iso={base.clearedAt} short />
          </span>
        )}
      </div>
      <table className={cn(TABLE, 'table-fixed')}>
        <thead>
          <tr>
            <th scope="col" className={cn(TH, 'w-[40%]')}>
              {m.common_name()}
            </th>
            <th scope="col" className={cn(TH, 'nav:w-[220px]')}>
              {m.players_bases_authorized()}
            </th>
            <th scope="col" className={cn(TH, DROP)}>
              {m.players_bases_removed()}
            </th>
          </tr>
        </thead>
        <tbody>
          {base.auths.map((auth) => {
            return (
              <tr
                key={`${auth.steamId}-${auth.authorizedAt}`}
                className={cn(TR, auth.removedAt && 'text-muted')}
              >
                <td className={TD}>
                  <span className="flex min-w-0 items-center gap-2">
                    <Link
                      to="/players/$steamId"
                      params={{ steamId: auth.steamId }}
                      className="truncate font-medium hover:underline"
                    >
                      {auth.name ?? auth.steamId}
                    </Link>
                    {auth.owner && (
                      <Chip className="h-[22px] px-2 text-[12.5px]">
                        {m.players_bases_owner()}
                      </Chip>
                    )}
                  </span>
                </td>
                <td className={cn(TD, 'text-[13.5px]')}>
                  <When iso={auth.authorizedAt} short />
                  {auth.inferred && (
                    <span className="block text-[12.5px] text-dim">
                      {m.players_session_inferred()}
                    </span>
                  )}
                </td>
                <td className={cn(TD, DROP, 'text-[13.5px]')}>
                  {auth.removedAt && (
                    <>
                      <When iso={auth.removedAt} short />
                      {auth.removeReason && (
                        <span className="ml-2 text-dim">
                          {REASON[auth.removeReason]()}
                        </span>
                      )}
                    </>
                  )}
                </td>
              </tr>
            )
          })}
        </tbody>
      </table>
    </div>
  )
}

interface Props {
  steamId: string
}

export const BasesTab = ({ steamId }: Props): JSX.Element => {
  const query = useInfiniteQuery(basesQueryOptions(steamId))
  const servers = useAllServers()
  const bases = useMemo(() => {
    return (query.data?.pages ?? []).flatMap((page) => {
      return page.items
    })
  }, [query.data])

  return (
    <section aria-label={m.players_tab_bases()} className="space-y-3">
      {query.error && <FormError>{errorMessage(query.error)}</FormError>}
      {query.data && bases.length === 0 && (
        <EmptyState>{m.players_bases_empty()}</EmptyState>
      )}
      {bases.map((base) => {
        return (
          <BaseCard
            key={base.id}
            base={base}
            steamId={steamId}
            serverName={
              servers.find((server) => {
                return server.id === base.serverId
              })?.name ?? base.serverId
            }
          />
        )
      })}
      {query.hasNextPage && (
        <Button
          size="sm"
          disabled={query.isFetchingNextPage}
          onClick={() => {
            void query.fetchNextPage()
          }}
        >
          {m.players_bases_more()}
        </Button>
      )}
    </section>
  )
}
