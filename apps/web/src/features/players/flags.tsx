import { IconEye, IconFlag } from '@tabler/icons-react'
import type { JSX } from 'react'
import { Chip } from '@/components/ui/chip'
import { cn } from '@/lib/utils'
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

export const flagLabel = (flag: PlayerFlag): string => {
  return FLAG_LABEL[flag]()
}

interface ChipProps {
  flag: PlayerFlag
  className?: string
}

// amber is a risk, watched is a note to self
export const FlagChip = ({ flag, className }: ChipProps): JSX.Element => {
  const watched = flag === 'watched'
  const Icon = watched ? IconEye : IconFlag
  return (
    <Chip
      tone={watched ? 'default' : 'watch'}
      className={cn('h-[22px] px-2 text-[12.5px]', className)}
    >
      <Icon aria-hidden="true" />
      {flagLabel(flag)}
    </Chip>
  )
}

interface Props {
  flags: PlayerFlag[]
  // one line: a phone shows the first flag and a count of the rest
  compact?: boolean
}

export const FlagChips = ({
  flags,
  compact = false,
}: Props): JSX.Element | null => {
  if (flags.length === 0) return null
  return (
    <span
      title={compact ? flags.map(flagLabel).join(', ') : undefined}
      className={cn(
        'flex min-w-0 gap-1.5',
        compact ? 'flex-nowrap overflow-hidden' : 'flex-wrap'
      )}
    >
      {flags.map((flag, index) => {
        return (
          <FlagChip
            key={flag}
            flag={flag}
            className={cn(
              compact && index > 0 && 'max-nav:hidden',
              compact && index > 1 && 'hidden'
            )}
          />
        )
      })}
      {compact && flags.length > 1 && (
        <Chip className="h-[22px] shrink-0 px-2 text-[12.5px] nav:hidden">
          {m.players_flags_more({ count: flags.length - 1 })}
        </Chip>
      )}
      {compact && flags.length > 2 && (
        <Chip className="h-[22px] shrink-0 px-2 text-[12.5px] max-nav:hidden">
          {m.players_flags_more({ count: flags.length - 2 })}
        </Chip>
      )}
    </span>
  )
}
