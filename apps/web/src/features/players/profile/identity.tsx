import { Link } from '@tanstack/react-router'
import type { JSX, ReactNode } from 'react'
import { EmptyState } from '@/components/ui/empty-state'
import { KeyValue } from '@/components/ui/key-value'
import { SectionHeading } from '@/components/ui/section-heading'
import { SteamId } from '@/components/ui/steam-id'
import { When } from '@/components/ui/when'
import { m } from '@/paraglide/messages.js'
import type { PlayerProfile } from '../queries'

interface Props {
  profile: PlayerProfile
}

const count = (value: number): string => {
  return value.toLocaleString()
}

export const Identity = ({ profile }: Props): JSX.Element => {
  const steam = profile.steamProfile
  const items: { label: string; value: ReactNode }[] = [
    {
      label: m.players_steam_id(),
      value: (
        <SteamId steamId={profile.steamId} className="text-[14.5px] text-fg" />
      ),
    },
    {
      label: m.players_column_first_seen(),
      value: <When iso={profile.firstSeenAt} />,
    },
    {
      label: m.players_column_last_seen(),
      value: profile.online ? (
        <span className="text-ok">{m.players_online_now()}</span>
      ) : (
        <When iso={profile.lastSeenAt} />
      ),
    },
    {
      label: m.players_count_sessions(),
      value: count(profile.counts.sessions),
    },
    { label: m.players_count_kills(), value: count(profile.counts.kills) },
    { label: m.players_count_deaths(), value: count(profile.counts.deaths) },
    {
      label: m.players_count_chat(),
      value: count(profile.counts.chatMessages),
    },
    {
      label: m.players_count_alerts(),
      value: (
        <span
          className={profile.counts.anticheatAlerts > 0 ? 'text-watch' : ''}
        >
          {count(profile.counts.anticheatAlerts)}
        </span>
      ),
    },
  ]

  const owner = profile.sessions.find((session) => {
    return session.ownerSteamId
  })?.ownerSteamId
  if (owner) {
    items.splice(1, 0, {
      label: m.players_family_share_owner(),
      value: (
        <Link
          to="/players/$steamId"
          params={{ steamId: owner }}
          className="hover:underline"
        >
          {owner}
        </Link>
      ),
    })
  }

  const steamItems: { label: string; value: ReactNode }[] = []
  if (steam?.accountCreatedAt) {
    steamItems.push({
      label: m.players_steam_created(),
      value: <When iso={steam.accountCreatedAt} />,
    })
  }
  if (steam?.profileVisibility) {
    steamItems.push({
      label: m.players_steam_visibility(),
      value: steam.profileVisibility,
    })
  }
  if (steam?.vacBanned !== null && steam?.vacBanned !== undefined) {
    steamItems.push({
      label: m.players_steam_vac(),
      value: steam.vacBanned ? (
        <span className="text-watch">
          {m.players_steam_bans({ count: steam.vacBanCount ?? 1 })}
        </span>
      ) : (
        m.players_steam_none()
      ),
    })
  }
  if (steam?.gameBanCount !== null && steam?.gameBanCount !== undefined) {
    steamItems.push({
      label: m.players_steam_game_bans(),
      value:
        steam.gameBanCount > 0 ? (
          <span className="text-watch">
            {m.players_steam_bans({ count: steam.gameBanCount })}
          </span>
        ) : (
          m.players_steam_none()
        ),
    })
  }
  if (steam?.communityBanned) {
    steamItems.push({
      label: m.players_steam_community(),
      value: <span className="text-watch">{m.players_steam_banned()}</span>,
    })
  }
  if (steam?.economyBan && steam.economyBan !== 'none') {
    steamItems.push({
      label: m.players_steam_economy(),
      value: <span className="text-watch">{steam.economyBan}</span>,
    })
  }
  if (steam?.lastBanAt) {
    steamItems.push({
      label: m.players_steam_last_ban(),
      value: <When iso={steam.lastBanAt} />,
    })
  }

  return (
    <section aria-labelledby="player-identity" className="space-y-8">
      <div>
        <SectionHeading id="player-identity" title={m.players_identity()} />
        <KeyValue items={items} className="mt-1" />
      </div>
      <div>
        <SectionHeading id="player-steam" title={m.players_steam_title()} />
        {steamItems.length > 0 ? (
          <KeyValue items={steamItems} className="mt-1" />
        ) : (
          <EmptyState>{m.players_steam_empty()}</EmptyState>
        )}
      </div>
    </section>
  )
}
