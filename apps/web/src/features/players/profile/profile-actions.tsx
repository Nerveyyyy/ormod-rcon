import { IconChevronDown } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import type { JSX } from 'react'
import { Menu } from '@/components/ui/menu'
import { useAccess } from '@/features/auth/permissions'
import { m } from '@/paraglide/messages.js'
import type { ProfileAction } from '../player-actions'
import { PlayerDialogs, playerMenuItems } from '../player-actions'
import type { PlayerProfile, Watched } from '../queries'
import { mutesQueryOptions } from '../queries'

interface Props {
  profile: PlayerProfile
  // a server the player is on and the caller may operate
  serverId?: string
  watch?: Watched
  action: ProfileAction | null
  onAction: (action: ProfileAction | null) => void
}

export const ProfileActions = ({
  profile,
  serverId,
  watch,
  action,
  onAction,
}: Props): JSX.Element | null => {
  const access = useAccess()
  const player = { steamId: profile.steamId, name: profile.name }
  const watched = profile.flags.includes('watched')
  const operate = { server: ['operate'] } as const
  const canWatch = watched
    ? watch !== undefined && access.canEvery(watch.serverIds, operate)
    : access.canAny(operate)
  const { data: mutes } = useQuery(mutesQueryOptions(profile.steamId))
  const items = playerMenuItems(
    {
      online: serverId !== undefined,
      watched,
      canOperate: serverId !== undefined,
      canWatch,
      canBan: access.canAny({ ban: ['create'] }),
      canMute: access.canAny(operate),
      muted: (mutes?.items.length ?? 0) > 0,
    },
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
        player={player}
        serverId={serverId}
        watched={watched}
        onClose={() => {
          onAction(null)
        }}
      />
    </>
  )
}
