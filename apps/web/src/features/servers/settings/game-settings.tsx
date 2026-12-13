import type { JSX } from 'react'
import { EmptyState } from '@/components/ui/empty-state'
import { KeyValue } from '@/components/ui/key-value'
import { SectionHeading } from '@/components/ui/section-heading'
import { When } from '@/components/ui/when'
import { m } from '@/paraglide/messages.js'
import type { Category, Draft, Settings } from './model'
import { CATEGORIES, categoryOf, FACT_KEYS, matches, ticksToMs } from './model'
import { SettingField } from './setting-field'

export const categoryLabel = (category: Category): string => {
  return {
    general: m.serversettings_tab_general,
    players: m.serversettings_tab_players,
    loot: m.serversettings_tab_loot,
    robots: m.serversettings_tab_robots,
    machines: m.serversettings_tab_machines,
    time: m.serversettings_tab_time,
    trade: m.serversettings_tab_trade,
    world: m.serversettings_tab_world,
    other: m.serversettings_tab_other,
  }[category]()
}

const isFact = (key: string): boolean => {
  return (FACT_KEYS as readonly string[]).includes(key)
}

export const keysByCategory = (
  settings: Settings
): Record<Category, string[]> => {
  const by = Object.fromEntries(
    CATEGORIES.map((category) => {
      return [category, [] as string[]]
    })
  ) as Record<Category, string[]>
  for (const key of Object.keys(settings)) {
    if (!isFact(key)) by[categoryOf(key)].push(key)
  }
  return by
}

const Facts = ({ settings }: { settings: Settings }): JSX.Element | null => {
  const items: { label: string; value: JSX.Element | string }[] = []
  const version = settings.ServerVersion
  if (typeof version === 'string') {
    items.push({ label: m.serversettings_fact_version(), value: version })
  }
  const time = (key: string, label: string): void => {
    const ticks = settings[key]
    if (typeof ticks !== 'number' || ticks <= 0) return
    items.push({
      label,
      value: <When iso={new Date(ticksToMs(ticks)).toISOString()} />,
    })
  }
  time('ServerWipeTime', m.serversettings_fact_wipe())
  time('LastPlayedTime', m.serversettings_fact_played())
  const count = (key: string, label: string): void => {
    const value = settings[key]
    if (typeof value === 'number') {
      items.push({ label, value: value.toLocaleString() })
    }
  }
  count('TotalEntityCount', m.serversettings_fact_entities())
  count('TotalObjectCount', m.serversettings_fact_objects())
  if (items.length === 0) return null
  return <KeyValue items={items} className="mb-6 max-w-3xl" />
}

interface Props {
  settings: Settings
  draft: Draft
  changed: Settings
  // the tab to show, or every category with a match while a query is typed
  category: Category
  query: string
  disabled: boolean
  onChange: (name: string, next: string | boolean) => void
}

export const GameSettings = ({
  settings,
  draft,
  changed,
  category,
  query,
  disabled,
  onChange,
}: Props): JSX.Element => {
  const grouped = keysByCategory(settings)
  const searching = query.trim() !== ''

  const rows = (keys: string[]): JSX.Element => {
    return (
      <div className="max-w-3xl border-t border-line">
        {keys.map((key) => {
          const original = settings[key]
          if (original === undefined) return null
          return (
            <SettingField
              key={key}
              name={key}
              original={original}
              draft={draft[key]}
              changed={key in changed}
              disabled={disabled}
              onChange={onChange}
            />
          )
        })}
      </div>
    )
  }

  if (searching) {
    const groups = CATEGORIES.map((id) => {
      return {
        id,
        keys: grouped[id].filter((key) => {
          return matches(key, query)
        }),
      }
    }).filter((group) => {
      return group.keys.length > 0
    })
    if (groups.length === 0) {
      return <EmptyState>{m.serversettings_no_match()}</EmptyState>
    }
    return (
      <div className="space-y-8">
        {groups.map((group) => {
          return (
            <section key={group.id}>
              <SectionHeading
                title={categoryLabel(group.id)}
                count={group.keys.length}
              />
              {rows(group.keys)}
            </section>
          )
        })}
      </div>
    )
  }

  return (
    <div>
      {category === 'general' && <Facts settings={settings} />}
      {category === 'world' && (
        <p className="mb-4 text-sm text-muted">
          {m.serversettings_world_note()}
        </p>
      )}
      {rows(grouped[category])}
    </div>
  )
}
