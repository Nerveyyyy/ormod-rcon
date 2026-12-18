import {
  IconClock,
  IconEye,
  IconGavel,
  IconHome,
  IconLink,
  IconLock,
  IconShield,
  IconWorld,
} from '@tabler/icons-react'
import type { ComponentType, JSX } from 'react'
import { Chip } from '@/components/ui/chip'
import { cn } from '@/lib/utils'
import { m } from '@/paraglide/messages.js'
import type { PlayerFlag } from './queries'
import { PLAYER_FLAGS } from './search'

interface FlagLook {
  label: () => string
  icon: ComponentType<{ 'aria-hidden'?: 'true'; className?: string }>
  // a border at lower alpha and a faint tint of the flag colour
  colour: string
  text: string
}

const FLAG_LOOK = {
  game_bans: {
    label: m.players_flag_game_bans,
    icon: IconGavel,
    colour: 'border-flag-game-bans/45 bg-flag-game-bans/10',
    text: 'text-flag-game-bans',
  },
  shared_ip_with_banned: {
    label: m.players_flag_shared_ip,
    icon: IconLink,
    colour: 'border-flag-shared-ip/45 bg-flag-shared-ip/10',
    text: 'text-flag-shared-ip',
  },
  shared_base_with_banned: {
    label: m.players_flag_shared_base,
    icon: IconHome,
    colour: 'border-flag-shared-base/45 bg-flag-shared-base/10',
    text: 'text-flag-shared-base',
  },
  anticheat: {
    label: m.players_flag_anticheat,
    icon: IconShield,
    colour: 'border-flag-anticheat/45 bg-flag-anticheat/10',
    text: 'text-flag-anticheat',
  },
  vpn: {
    label: m.players_flag_vpn,
    icon: IconWorld,
    colour: 'border-flag-vpn/45 bg-flag-vpn/10',
    text: 'text-flag-vpn',
  },
  new_account: {
    label: m.players_flag_new_account,
    icon: IconClock,
    colour: 'border-flag-new-account/45 bg-flag-new-account/10',
    text: 'text-flag-new-account',
  },
  private_profile: {
    label: m.players_flag_private_profile,
    icon: IconLock,
    colour: 'border-flag-private-profile/45 bg-flag-private-profile/10',
    text: 'text-flag-private-profile',
  },
  watched: {
    label: m.players_flag_watched,
    icon: IconEye,
    colour: 'border-flag-watched/45 bg-flag-watched/10',
    text: 'text-flag-watched',
  },
} satisfies Record<PlayerFlag, FlagLook>

export const flagLabel = (flag: PlayerFlag): string => {
  return FLAG_LOOK[flag].label()
}

interface IconProps {
  flag: PlayerFlag
}

// the flag icon in its own colour, for the filter chips
export const FlagIcon = ({ flag }: IconProps): JSX.Element => {
  const { icon: Icon, text } = FLAG_LOOK[flag]
  return <Icon aria-hidden="true" className={cn('size-4', text)} />
}

// worst first, whatever order the api sent
const bySeverity = (flags: PlayerFlag[]): PlayerFlag[] => {
  return [...flags].sort((a, b) => {
    return PLAYER_FLAGS.indexOf(a) - PLAYER_FLAGS.indexOf(b)
  })
}

interface ChipProps {
  flag: PlayerFlag
  // the icon alone, named by a title and a label
  iconOnly?: boolean
  className?: string
}

export const FlagChip = ({
  flag,
  iconOnly = false,
  className,
}: ChipProps): JSX.Element => {
  const { icon: Icon, colour, text } = FLAG_LOOK[flag]
  const label = flagLabel(flag)
  return (
    <Chip
      className={cn(
        'h-[22px] px-2 text-[12.5px]',
        colour,
        text,
        iconOnly && 'w-[22px] justify-center px-0',
        className
      )}
      title={iconOnly ? label : undefined}
      aria-label={iconOnly ? label : undefined}
    >
      <Icon aria-hidden="true" />
      {!iconOnly && <span className="truncate">{label}</span>}
    </Chip>
  )
}

interface Props {
  flags: PlayerFlag[]
  // one line: the worst two as labelled chips (the worst one from 5 flags up)
  // and the rest as icons, and a phone shows the worst one and a count
  compact?: boolean
}

export const FlagChips = ({
  flags,
  compact = false,
}: Props): JSX.Element | null => {
  if (flags.length === 0) return null
  const sorted = bySeverity(flags)
  const labelled = flags.length > 4 ? 1 : 2
  return (
    <span
      title={compact ? sorted.map(flagLabel).join(', ') : undefined}
      className={cn(
        'flex min-w-0 gap-1.5',
        compact ? 'flex-nowrap gap-1 overflow-hidden' : 'flex-wrap'
      )}
    >
      {sorted.map((flag, index) => {
        return (
          <FlagChip
            key={flag}
            flag={flag}
            iconOnly={compact && index >= labelled}
            className={cn(
              compact && index > 0 && 'max-nav:hidden',
              compact && index >= labelled && 'shrink-0',
              compact && index === 0 && 'min-w-0 shrink'
            )}
          />
        )
      })}
      {compact && flags.length > 1 && (
        <Chip className="h-[22px] shrink-0 px-2 text-[12.5px] nav:hidden">
          {m.players_flags_more({ count: flags.length - 1 })}
        </Chip>
      )}
    </span>
  )
}
