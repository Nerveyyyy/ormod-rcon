import { useQuery } from '@tanstack/react-query'
import type { JSX } from 'react'
import { EmptyState } from '@/components/ui/empty-state'
import { SectionHeading } from '@/components/ui/section-heading'
import { communityQueryOptions } from '@/features/community/queries'
import { m } from '@/paraglide/messages.js'
import { flagReason } from '../flag-reasons'
import { FlagChip } from '../flags'
import type { PlayerProfile, Watched } from '../queries'

interface Props {
  profile: PlayerProfile
  watch?: Watched | null
}

export const FlagList = ({ profile, watch }: Props): JSX.Element => {
  const { data: community } = useQuery(communityQueryOptions)

  return (
    <section aria-labelledby="player-flags">
      <SectionHeading
        id="player-flags"
        title={m.players_flags_title()}
        count={profile.flags.length}
      />
      {profile.flags.length === 0 ? (
        <EmptyState>{m.players_flags_empty()}</EmptyState>
      ) : (
        <ul className="mt-1 divide-y divide-line border-y border-line">
          {profile.flags.map((flag) => {
            return (
              <li
                key={flag}
                className="grid gap-1 py-2.5 nav:grid-cols-[180px_minmax(0,1fr)] nav:items-baseline nav:gap-4"
              >
                <span>
                  <FlagChip flag={flag} />
                </span>
                <span className="text-[14.5px] text-fg/90">
                  {flagReason(flag, { profile, community, watch })}
                </span>
              </li>
            )
          })}
        </ul>
      )}
    </section>
  )
}
