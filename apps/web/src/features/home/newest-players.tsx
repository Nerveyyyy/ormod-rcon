import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import type { JSX } from 'react'
import { EmptyState } from '@/components/ui/empty-state'
import { SectionHeading } from '@/components/ui/section-heading'
import { NUM, TABLE, TD, TR } from '@/components/ui/table'
import { When } from '@/components/ui/when'
import { FlagChips } from '@/features/players/flags'
import { newestPlayersQueryOptions } from '@/features/players/queries'
import { cn } from '@/lib/utils'
import { m } from '@/paraglide/messages.js'

export const NewestPlayers = (): JSX.Element => {
  const { data, isPending } = useQuery(newestPlayersQueryOptions(8))
  const players = data?.items ?? []

  return (
    <section aria-labelledby="home-newest">
      <SectionHeading id="home-newest" title={m.home_newest_title()}>
        <Link to="/players" className="text-sm text-muted hover:text-fg">
          {m.home_newest_all()}
        </Link>
      </SectionHeading>
      {players.length === 0 ? (
        <EmptyState>
          {isPending ? m.common_loading() : m.home_newest_empty()}
        </EmptyState>
      ) : (
        <table className={cn(TABLE, 'mt-1')}>
          <tbody>
            {players.map((player) => {
              return (
                <tr key={player.steamId} className={TR}>
                  <td className={cn(TD, 'max-w-0 w-full')}>
                    <span className="flex items-center gap-3">
                      <Link
                        to="/players/$steamId"
                        params={{ steamId: player.steamId }}
                        className="truncate font-medium hover:underline"
                      >
                        {player.name}
                      </Link>
                      <FlagChips flags={player.flags} />
                    </span>
                  </td>
                  <td className={cn(TD, NUM, 'text-[13.5px]')}>
                    <When iso={player.firstSeenAt} short />
                  </td>
                </tr>
              )
            })}
          </tbody>
        </table>
      )}
    </section>
  )
}
