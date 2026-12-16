import type { JSX } from 'react'
import { useId } from 'react'
import { cn } from '@/lib/utils'
import { m } from '@/paraglide/messages.js'
import type { DeathBy, Reason } from './heat'
import { DEATH_GROUPS } from './heat'

interface Props {
  reasons: Reason[]
  by: DeathBy | undefined
  onPick: (by: DeathBy | undefined) => void
}

export const HeatCauses = ({
  reasons,
  by,
  onPick,
}: Props): JSX.Element | null => {
  const id = useId()
  const counts = new Map<DeathBy, number>()
  for (const reason of reasons) {
    counts.set(reason.by, (counts.get(reason.by) ?? 0) + reason.count)
  }
  const groups = [...counts].sort((a, b) => {
    return b[1] - a[1]
  })
  if (groups.length === 0) return null

  return (
    <section aria-labelledby={id} className="px-2.5 pb-3 max-nav:px-1.5">
      <h3 id={id} className="px-2.5 py-1 text-sm font-semibold text-fg">
        {m.map_heat_causes()}
      </h3>
      {groups.map(([group, count]) => {
        const pressed = by === group
        return (
          <button
            key={group}
            type="button"
            aria-pressed={pressed}
            onClick={() => {
              onPick(pressed ? undefined : group)
            }}
            className={cn(
              'flex w-full justify-between gap-3 rounded-[7px] px-2.5 py-1.5 text-left text-sm font-medium transition-colors duration-150 hover:bg-fg/4 focus-visible:-outline-offset-2 aria-pressed:bg-accent/10'
            )}
          >
            {DEATH_GROUPS[group]()}
            <span className="font-normal text-muted">{count}</span>
          </button>
        )
      })}
    </section>
  )
}
