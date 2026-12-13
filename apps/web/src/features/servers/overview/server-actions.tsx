import {
  IconClock,
  IconCloud,
  IconPackage,
  IconPower,
  IconSpeakerphone,
} from '@tabler/icons-react'
import type { JSX } from 'react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { ConfirmDialog, Dialog } from '@/components/ui/dialog'
import type { MenuItem } from '@/components/ui/menu'
import { Menu } from '@/components/ui/menu'
import { useServerCan } from '@/features/auth/permissions'
import { m } from '@/paraglide/messages.js'
import type { Weather } from '../queries'
import { useRespawnLoot, useShutdown } from '../queries'
import { AnnounceForm, TimeForm, WeatherForm } from './server-dialogs'

type Open = 'announce' | 'time' | 'weather' | 'loot' | 'shutdown' | null

interface Props {
  serverId: string
  serverName: string
  weather?: Weather
}

export const ServerActions = ({
  serverId,
  serverName,
  weather,
}: Props): JSX.Element | null => {
  const [open, setOpen] = useState<Open>(null)
  const canOperate = useServerCan(serverId, { server: ['operate'] })
  const canManage = useServerCan(serverId, { server: ['manage'] })
  const canShutdown = useServerCan(serverId, { server: ['shutdown'] })
  const loot = useRespawnLoot(serverId)
  const shutdown = useShutdown(serverId)

  const close = (): void => {
    setOpen(null)
  }
  const items: MenuItem[] = []
  if (canManage) {
    items.push(
      {
        label: m.overview_action_time(),
        icon: IconClock,
        onSelect: () => {
          setOpen('time')
        },
      },
      {
        label: m.overview_action_weather(),
        icon: IconCloud,
        onSelect: () => {
          setOpen('weather')
        },
      },
      {
        label: m.overview_action_loot(),
        icon: IconPackage,
        onSelect: () => {
          setOpen('loot')
        },
      }
    )
  }
  if (canShutdown) {
    items.push({
      label: m.overview_action_shutdown(),
      icon: IconPower,
      danger: true,
      onSelect: () => {
        setOpen('shutdown')
      },
    })
  }
  if (!canOperate && items.length === 0) return null

  return (
    <>
      {canOperate && (
        <Button
          onClick={() => {
            setOpen('announce')
          }}
        >
          <IconSpeakerphone aria-hidden="true" />
          {m.overview_action_announce()}
        </Button>
      )}
      {items.length > 0 && (
        <Menu
          label={m.ui_more_actions()}
          title={serverName}
          items={items}
          className="size-10"
        />
      )}

      <Dialog
        open={open === 'announce'}
        onClose={close}
        title={m.overview_announce_title()}
        description={m.overview_announce_description()}
      >
        <AnnounceForm serverId={serverId} onClose={close} />
      </Dialog>
      <Dialog
        open={open === 'time'}
        onClose={close}
        title={m.overview_time_title()}
        description={m.overview_time_description()}
      >
        <TimeForm serverId={serverId} onClose={close} />
      </Dialog>
      <Dialog
        open={open === 'weather'}
        onClose={close}
        title={m.overview_weather_title()}
      >
        <WeatherForm serverId={serverId} current={weather} onClose={close} />
      </Dialog>
      <ConfirmDialog
        open={open === 'loot'}
        onClose={() => {
          close()
          loot.reset()
        }}
        title={m.overview_loot_title()}
        description={m.overview_loot_description({ name: serverName })}
        confirmLabel={m.overview_action_loot()}
        pending={loot.isPending}
        error={loot.error}
        onConfirm={() => {
          loot.mutate(undefined, {
            onSuccess: (): void => {
              toast.success(m.overview_loot_done())
              close()
            },
          })
        }}
      />
      <ConfirmDialog
        open={open === 'shutdown'}
        onClose={() => {
          close()
          shutdown.reset()
        }}
        title={m.overview_shutdown_title({ name: serverName })}
        description={m.overview_shutdown_description()}
        confirmText={serverName}
        confirmLabel={m.overview_action_shutdown()}
        pendingLabel={m.overview_shutdown_pending()}
        pending={shutdown.isPending}
        error={shutdown.error}
        danger
        onConfirm={() => {
          shutdown.mutate(undefined, {
            onSuccess: (): void => {
              toast.success(m.overview_shutdown_done({ name: serverName }))
              close()
            },
          })
        }}
      />
    </>
  )
}
