import type { Community } from '@/features/community/queries'
import { m } from '@/paraglide/messages.js'
import type { PlayerFlag, PlayerProfile, Watched } from './queries'

const DAY = 86_400_000

interface Context {
  profile: PlayerProfile
  community?: Pick<Community, 'alertCount' | 'alertWindowDays'>
  watch?: Watched | null
  now?: number
}

// one line on why the api raised a flag, from what the profile carries
export const flagReason = (
  flag: PlayerFlag,
  { profile, community, watch, now = Date.now() }: Context
): string => {
  const steam = profile.steamProfile
  switch (flag) {
    case 'new_account': {
      const created = steam?.accountCreatedAt
      if (!created) return m.players_reason_account_unknown()
      const days = Math.max(
        0,
        Math.floor((now - new Date(created).getTime()) / DAY)
      )
      return m.players_reason_account_age({ days })
    }
    case 'private_profile':
      return m.players_reason_private()
    case 'game_bans':
      return m.players_reason_game_bans({
        vac: steam?.vacBanCount ?? (steam?.vacBanned ? 1 : 0),
        game: steam?.gameBanCount ?? 0,
      })
    case 'vpn': {
      const latest = [...profile.ips].sort((a, b) => {
        return b.lastSeenAt.localeCompare(a.lastSeenAt)
      })[0]
      if (!latest) return m.players_reason_vpn_unknown()
      return latest.info?.proxy
        ? m.players_reason_vpn({ ip: latest.ip })
        : m.players_reason_hosting({ ip: latest.ip })
    }
    case 'shared_ip_with_banned':
      return m.players_reason_shared_ip()
    case 'shared_base_with_banned':
      return m.players_reason_shared_base()
    case 'anticheat':
      return community
        ? m.players_reason_anticheat({
            count: community.alertCount,
            days: community.alertWindowDays,
          })
        : m.players_reason_anticheat_unknown()
    case 'watched':
      return watch?.reason ?? m.players_reason_watched()
  }
}
