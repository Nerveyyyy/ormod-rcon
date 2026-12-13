import { IconFlag } from '@tabler/icons-react'
import type { JSX } from 'react'
import { Chip } from '@/components/ui/chip'
import { m } from '@/paraglide/messages.js'
import type { PlayerFlag } from './queries'

const FLAG_LABEL = {
  vpn: m.players_flag_vpn,
  new_account: m.players_flag_new_account,
  private_profile: m.players_flag_private_profile,
  game_bans: m.players_flag_game_bans,
  shared_ip_with_banned: m.players_flag_shared_ip,
  anticheat: m.players_flag_anticheat,
  watched: m.players_flag_watched,
} satisfies Record<PlayerFlag, () => string>

interface Props {
  flags: PlayerFlag[]
}

export const FlagChips = ({ flags }: Props): JSX.Element | null => {
  if (flags.length === 0) return null
  return (
    <span className="flex min-w-0 flex-wrap gap-1.5">
      {flags.map((flag) => {
        return (
          <Chip key={flag} tone="watch" className="h-[22px] px-2 text-[12.5px]">
            <IconFlag aria-hidden="true" />
            {FLAG_LABEL[flag]()}
          </Chip>
        )
      })}
    </span>
  )
}
