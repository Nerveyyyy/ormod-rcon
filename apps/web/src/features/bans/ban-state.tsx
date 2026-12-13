import type { JSX } from 'react'
import { StateDot } from '@/components/ui/state-dot'
import { m } from '@/paraglide/messages.js'

interface Props {
  active: boolean
  className?: string
}

export const BanState = ({ active, className }: Props): JSX.Element => {
  return (
    <StateDot
      tone={active ? 'bad' : 'offline'}
      label={active ? m.players_ban_active() : m.players_ban_lifted()}
      className={className}
    />
  )
}

export const sourceLabel = (source: 'panel' | 'game'): string => {
  return source === 'game' ? m.bans_source_game() : m.bans_source_panel()
}
