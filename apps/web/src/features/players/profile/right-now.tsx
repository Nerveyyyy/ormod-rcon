import {
  IconArrowBarUp,
  IconArrowsExchange,
  IconCopy,
} from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import type { JSX } from 'react'
import { useState } from 'react'
import { toast } from 'sonner'
import { Button } from '@/components/ui/button'
import { Chip } from '@/components/ui/chip'
import { KeyValue } from '@/components/ui/key-value'
import { Meter } from '@/components/ui/meter'
import { SectionHeading } from '@/components/ui/section-heading'
import type { Tone } from '@/components/ui/state-dot'
import { serverSettingsQueryOptions } from '@/features/servers/settings/queries'
import { m } from '@/paraglide/messages.js'
import type { SnapshotScope } from './snapshots'
import { SnapshotBar, useSnapshots } from './snapshots'
import { SnapshotSteps } from './timeline'

// the game's default, for a server that cannot be asked right now
const DEFAULT_MAX_HEALTH = 100

const num = (value: number): string => {
  return Math.round(value).toLocaleString()
}

const levelTone = (value: number, max: number): Tone => {
  if (value <= max * 0.2) return 'bad'
  return value <= max * 0.4 ? 'watch' : 'ok'
}

interface VitalProps {
  label: string
  value: number
  max: number
  // replaces the figure
  text?: string
}

const Vital = ({ label, value, max, text }: VitalProps): JSX.Element => {
  return (
    <div className="space-y-2">
      <p className="flex items-baseline justify-between gap-2 text-[14.5px]">
        <span className="text-muted">{label}</span>
        {text ? (
          <span className="font-medium text-bad">{text}</span>
        ) : (
          <span className="font-medium">
            {num(value)}
            <span className="font-normal text-dim"> / {num(max)}</span>
          </span>
        )}
      </p>
      <Meter
        label={label}
        value={Math.max(0, value)}
        max={max}
        tone={levelTone(value, max)}
        mini
      />
    </div>
  )
}

interface Props {
  scope: SnapshotScope
  // on the server of the open session, when the caller may operate it
  onTeleport?: () => void
  onUnstick?: () => void
}

export const RightNow = ({
  scope,
  onTeleport,
  onUnstick,
}: Props): JSX.Element => {
  const history = useSnapshots(scope, 'data')
  const { entries } = history
  const { data: settings } = useQuery(
    serverSettingsQueryOptions(scope.serverId, true)
  )
  const [picked, setPicked] = useState<string | null>(null)
  const shown =
    entries.find((entry) => {
      return entry.id === picked
    }) ?? entries[0]
  const data = shown?.data
  const position = data
    ? [data.location.x, data.location.y, data.location.z]
        .map((value) => {
          return value.toFixed(1)
        })
        .join(', ')
    : ''

  return (
    <section aria-labelledby="player-now" className="space-y-3">
      <div>
        <SectionHeading
          id="player-now"
          title={
            scope.online ? m.players_now_title() : m.players_now_title_offline()
          }
        />
        <SnapshotBar scope={scope} history={history} takenAt={shown?.takenAt}>
          {shown && entries.length > 1 && (
            <SnapshotSteps
              entries={entries}
              selectedId={shown.id}
              onSelect={setPicked}
            />
          )}
        </SnapshotBar>
      </div>
      {data && (
        <>
          <div className="grid gap-x-8 gap-y-4 border-t border-line pt-4 sm:grid-cols-3">
            <Vital
              label={m.players_data_health()}
              value={data.isDead ? 0 : data.health}
              max={Number(settings?.PlayerMaxHealth) || DEFAULT_MAX_HEALTH}
              text={data.isDead ? m.players_data_dead() : undefined}
            />
            <Vital
              label={m.players_data_food()}
              value={data.food}
              max={data.maxFood}
            />
            <Vital
              label={m.players_data_water()}
              value={data.water}
              max={data.maxWater}
            />
          </div>
          <div className="flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-line pt-3 text-[14.5px]">
            <span className="text-muted">{m.players_data_position()}</span>
            <button
              type="button"
              aria-label={m.players_data_position_copy({ position })}
              className="inline-flex items-center gap-1.5 rounded-sm font-mono text-[13.5px] text-fg transition-colors duration-150 hover:text-title [&_svg]:text-dim"
              onClick={async () => {
                try {
                  await navigator.clipboard.writeText(position)
                  toast(m.players_data_position_copied())
                } catch {
                  toast.error(m.error_generic())
                }
              }}
            >
              {position}
              <IconCopy size={15} aria-hidden="true" />
            </button>
            <span className="ml-auto flex gap-2">
              {onTeleport && (
                <Button size="sm" onClick={onTeleport}>
                  <IconArrowsExchange aria-hidden="true" />
                  {m.players_teleport_submit()}
                </Button>
              )}
              {onUnstick && (
                <Button size="sm" onClick={onUnstick}>
                  <IconArrowBarUp aria-hidden="true" />
                  {m.players_action_unstick()}
                </Button>
              )}
            </span>
          </div>
          <KeyValue
            className="border-t border-line"
            items={[
              {
                label: m.players_data_temperature(),
                value: num(data.temperature),
              },
              { label: m.players_data_xp(), value: num(data.xp) },
              { label: m.players_data_money(), value: num(data.money) },
              {
                label: m.players_data_skills({ count: data.skills.length }),
                value: (
                  <span className="flex flex-wrap justify-end gap-1.5">
                    {data.skills.map((skill) => {
                      return (
                        <Chip
                          key={skill}
                          className="h-[22px] px-2 text-[12.5px]"
                        >
                          {skill}
                        </Chip>
                      )
                    })}
                  </span>
                ),
              },
            ]}
          />
        </>
      )}
    </section>
  )
}
