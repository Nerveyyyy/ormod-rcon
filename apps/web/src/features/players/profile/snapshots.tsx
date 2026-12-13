import { IconRefresh } from '@tabler/icons-react'
import { useQuery } from '@tanstack/react-query'
import { Link } from '@tanstack/react-router'
import type { JSX } from 'react'
import { useState } from 'react'
import { Button } from '@/components/ui/button'
import { Chip, FilterChip } from '@/components/ui/chip'
import { EmptyState } from '@/components/ui/empty-state'
import { FormError } from '@/components/ui/form-error'
import { KeyValue } from '@/components/ui/key-value'
import { SectionHeading } from '@/components/ui/section-heading'
import { When } from '@/components/ui/when'
import { errorMessage } from '@/lib/errors'
import { m } from '@/paraglide/messages.js'
import type { InventoryItem } from '../inventory-tree'
import { inventoryTree } from '../inventory-tree'
import type { SnapshotKind, Snapshots } from '../queries'
import { snapshotQueryOptions, useRefreshSnapshot } from '../queries'

const KINDS = {
  data: m.players_snapshot_data,
  inventory: m.players_snapshot_inventory,
  party: m.players_snapshot_party,
  'combat-log': m.players_snapshot_combat,
} satisfies Record<SnapshotKind, () => string>

const num = (value: number): string => {
  return Math.round(value).toLocaleString()
}

const PlayerData = ({ data }: { data: Snapshots['data']['data'] }) => {
  return (
    <div className="space-y-3">
      <KeyValue
        items={[
          {
            label: m.players_data_health(),
            value: data.isDead ? (
              <span className="text-bad">{m.players_data_dead()}</span>
            ) : (
              num(data.health)
            ),
          },
          {
            label: m.players_data_food(),
            value: `${num(data.food)} / ${num(data.maxFood)}`,
          },
          {
            label: m.players_data_water(),
            value: `${num(data.water)} / ${num(data.maxWater)}`,
          },
          { label: m.players_data_temperature(), value: num(data.temperature) },
          { label: m.players_data_xp(), value: num(data.xp) },
          { label: m.players_data_money(), value: num(data.money) },
        ]}
      />
      <div>
        <p className="py-2 text-[14.5px] text-muted">
          {m.players_data_skills({ count: data.skills.length })}
        </p>
        {data.skills.length > 0 && (
          <div className="flex flex-wrap gap-1.5">
            {data.skills.map((skill) => {
              return (
                <Chip key={skill} className="h-[24px] text-[12.5px]">
                  {skill}
                </Chip>
              )
            })}
          </div>
        )}
      </div>
    </div>
  )
}

const ItemTree = ({ items }: { items: InventoryItem[] }): JSX.Element => {
  return (
    <ul className="space-y-0.5 border-l border-line pl-4 first:border-l-0 first:pl-0">
      {items.map((item) => {
        return (
          <li key={item.entityId}>
            <div className="flex items-baseline gap-3 py-1 text-[14px]">
              <span className="text-fg">{item.itemId}</span>
              <span className="text-[13px] text-dim">
                {m.players_inventory_slot({ slot: item.slot })}
              </span>
              {item.tags.length > 0 && (
                <span className="truncate text-[13px] text-dim">
                  {item.tags
                    .map((tag) => {
                      return `${tag.key} ${tag.value}`
                    })
                    .join(', ')}
                </span>
              )}
            </div>
            {item.children.length > 0 && <ItemTree items={item.children} />}
          </li>
        )
      })}
    </ul>
  )
}

const SnapshotView = <K extends SnapshotKind>({
  kind,
  snapshot,
}: {
  kind: K
  snapshot: Snapshots[K]
}): JSX.Element => {
  switch (kind) {
    case 'data':
      return <PlayerData data={(snapshot as Snapshots['data']).data} />
    case 'inventory': {
      const tree = inventoryTree(
        (snapshot as Snapshots['inventory']).data.nodes
      )
      return tree.length === 0 ? (
        <EmptyState>{m.players_inventory_empty()}</EmptyState>
      ) : (
        <ItemTree items={tree} />
      )
    }
    case 'party': {
      const { parties } = (snapshot as Snapshots['party']).data
      if (parties.length === 0) {
        return <EmptyState>{m.players_party_empty()}</EmptyState>
      }
      return (
        <ul className="divide-y divide-line">
          {parties.flatMap((party) => {
            return party.members.map((member) => {
              return (
                <li
                  key={`${party.leaderSteamId}-${member.steamId}`}
                  className="flex items-center justify-between gap-3 py-2 text-[14.5px]"
                >
                  <Link
                    to="/players/$steamId"
                    params={{ steamId: member.steamId }}
                    className="font-medium hover:underline"
                  >
                    {member.displayName}
                  </Link>
                  {member.steamId === party.leaderSteamId && (
                    <Chip className="h-[22px] px-2 text-[12.5px]">
                      {m.players_party_leader()}
                    </Chip>
                  )}
                </li>
              )
            })
          })}
        </ul>
      )
    }
    default: {
      const { lines } = (snapshot as Snapshots['combat-log']).data
      return lines.length === 0 ? (
        <EmptyState>{m.players_combat_empty()}</EmptyState>
      ) : (
        <ol className="space-y-1 font-mono text-[13px] leading-relaxed text-fg/90">
          {lines.map((line, index) => {
            // biome-ignore lint/suspicious/noArrayIndexKey: log lines repeat and keep their order
            return <li key={index}>{line}</li>
          })}
        </ol>
      )
    }
  }
}

interface PanelProps {
  serverId: string
  steamId: string
  kind: SnapshotKind
}

const Panel = ({ serverId, steamId, kind }: PanelProps): JSX.Element => {
  const query = useQuery(snapshotQueryOptions(serverId, steamId, kind))
  const refresh = useRefreshSnapshot(serverId, steamId, kind)
  const error = refresh.error ?? query.error

  return (
    <div className="space-y-3">
      <div className="flex min-h-[34px] items-center justify-between gap-3 border-b border-line pb-2 text-[13.5px] text-muted">
        <span>
          {query.data ? (
            <>
              {m.players_snapshot_fetched()} <When iso={query.data.fetchedAt} />
            </>
          ) : (
            m.players_snapshot_asking()
          )}
        </span>
        <Button
          variant="plain"
          size="sm"
          disabled={refresh.isPending || query.isFetching}
          onClick={() => {
            refresh.mutate()
          }}
        >
          <IconRefresh aria-hidden="true" />
          {refresh.isPending
            ? m.players_snapshot_refreshing()
            : m.players_snapshot_refresh()}
        </Button>
      </div>
      {error && <FormError>{errorMessage(error)}</FormError>}
      {query.data && <SnapshotView kind={kind} snapshot={query.data} />}
    </div>
  )
}

interface Props {
  steamId: string
  // the open session's server, none while the player is offline
  serverId?: string
}

export const SnapshotsSection = ({ steamId, serverId }: Props): JSX.Element => {
  const [kind, setKind] = useState<SnapshotKind | null>(null)

  return (
    <section aria-labelledby="player-snapshots" className="space-y-3">
      <SectionHeading
        id="player-snapshots"
        title={m.players_snapshots_title()}
      />
      {serverId ? (
        <>
          <div className="flex flex-wrap gap-1.5">
            {(Object.keys(KINDS) as SnapshotKind[]).map((key) => {
              return (
                <FilterChip
                  key={key}
                  active={kind === key}
                  onClick={() => {
                    setKind(key)
                  }}
                >
                  {KINDS[key]()}
                </FilterChip>
              )
            })}
          </div>
          {kind ? (
            <Panel
              key={kind}
              serverId={serverId}
              steamId={steamId}
              kind={kind}
            />
          ) : (
            <EmptyState>{m.players_snapshots_hint()}</EmptyState>
          )}
        </>
      ) : (
        <EmptyState>{m.players_snapshots_offline()}</EmptyState>
      )}
    </section>
  )
}
