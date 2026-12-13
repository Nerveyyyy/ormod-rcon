import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import type { JSX } from 'react'
import { EmptyState } from '@/components/ui/empty-state'
import { SectionHeading } from '@/components/ui/section-heading'
import { shortSteamId } from '@/components/ui/steam-id'
import { NUM, TABLE, TD, TR } from '@/components/ui/table'
import { When } from '@/components/ui/when'
import { recentBansQueryOptions } from '@/features/bans/queries'
import { cn } from '@/lib/utils'
import { m } from '@/paraglide/messages.js'

export const RecentBans = (): JSX.Element => {
  const { data, isPending } = useQuery(recentBansQueryOptions(5))
  const bans = data?.items ?? []

  return (
    <section aria-labelledby="home-bans">
      <SectionHeading id="home-bans" title={m.home_bans_title()}>
        <Link to="/bans" className="text-sm text-muted hover:text-fg">
          {m.home_bans_all()}
        </Link>
      </SectionHeading>
      {bans.length === 0 ? (
        <EmptyState>
          {isPending ? m.common_loading() : m.home_bans_empty()}
        </EmptyState>
      ) : (
        <table className={cn(TABLE, 'mt-1 table-fixed')}>
          <tbody>
            {bans.map((ban) => {
              return (
                <tr key={ban.id} className={TR}>
                  <td className={cn(TD, 'max-w-0 w-[7.5rem]')}>
                    {ban.steamId ? (
                      <Link
                        to="/players/$steamId"
                        params={{ steamId: ban.steamId }}
                        title={ban.steamId}
                        className={
                          ban.name
                            ? 'block truncate font-medium hover:underline'
                            : 'font-mono text-[13px] hover:underline'
                        }
                      >
                        {ban.name ?? shortSteamId(ban.steamId)}
                      </Link>
                    ) : null}
                  </td>
                  <td className={cn(TD, 'text-muted')} title={ban.reason}>
                    {ban.reason}
                  </td>
                  <td className={cn(TD, NUM, 'w-20 text-[13.5px]')}>
                    <When iso={ban.createdAt} short />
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
