import { IconChevronDown } from '@tabler/icons-react'
import type { JSX } from 'react'
import { Menu } from '@/components/ui/menu'
import { useCan } from '@/features/auth/permissions'
import { m } from '@/paraglide/messages.js'
import type { ProfileAction } from '../player-actions'
import { PlayerDialogs, playerMenuItems } from '../player-actions'
import type { PlayerProfile } from '../queries'

interface Props {
  profile: PlayerProfile
  serverId?: string
  action: ProfileAction | null
  onAction: (action: ProfileAction | null) => void
}

export const ProfileActions = ({
  profile,
  serverId,
  action,
  onAction,
}: Props): JSX.Element | null => {
  const canOperate = useCan({ server: ['operate'] })
  const canBan = useCan({ ban: ['create'] })
  const watched = profile.flags.includes('watched')
  const items = playerMenuItems(
    { online: serverId !== undefined, watched, canOperate, canBan },
    onAction
  )

  return (
    <>
      {items.length > 0 && (
        <Menu label={m.ui_actions()} title={profile.name} items={items}>
          {m.ui_actions()}
          <IconChevronDown aria-hidden="true" className="text-dim" />
        </Menu>
      )}
      <PlayerDialogs
        action={action}
        player={{ steamId: profile.steamId, name: profile.name }}
        serverId={serverId}
        watched={watched}
        onClose={() => {
          onAction(null)
        }}
      />
    </>
  )
}
