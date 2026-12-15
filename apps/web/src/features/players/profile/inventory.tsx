import {
  IconArrowsMove,
  IconChevronRight,
  IconPlus,
  IconRefresh,
} from '@tabler/icons-react'
import type { ComponentType, JSX } from 'react'
import { useMemo, useState } from 'react'
import { EmptyState } from '@/components/ui/empty-state'
import { dateTime } from '@/lib/time'
import { cn } from '@/lib/utils'
import { m } from '@/paraglide/messages.js'
import type {
  InventoryDiff,
  InventoryItem,
  InventoryNode,
  Mark,
} from '../inventory-tree'
import {
  amountOf,
  countItems,
  countMarks,
  diffInventory,
  loadedRound,
  stackItems,
  wornItems,
} from '../inventory-tree'
import { ItemArt } from '../item-art'
import type { Quality } from '../items'
import { itemName, itemQuality, readableId } from '../items'
import type { SnapshotScope } from './snapshots'
import { InlineSelect, SnapshotBar, useSnapshots } from './snapshots'
import type { TimelineEntry } from './timeline'
import { SnapshotSteps, Timeline } from './timeline'

const SLOT_LABEL: Record<number, () => string> = {
  1: m.players_item_slot_legs,
  2: m.players_item_slot_torso,
  5: m.players_item_slot_head,
  7: m.players_item_slot_belt,
  8: m.players_item_slot_backpack,
}

const QUALITY_LABEL = {
  low: m.players_item_quality_low,
  ref: m.players_item_quality_ref,
  high: m.players_item_quality_high,
} satisfies Record<Quality, () => string>

const QUALITY_LEVEL = {
  low: 1,
  ref: 2,
  high: 3,
} satisfies Record<Quality, number>

interface MarkLook {
  ring: string
  badge: string
  icon: ComponentType<{ size?: number; stroke?: number }>
}

const MARK_LOOK = {
  gained: { ring: 'ring-ok', badge: 'bg-ok', icon: IconPlus },
  moved: {
    ring: 'ring-restarting',
    badge: 'bg-restarting',
    icon: IconArrowsMove,
  },
  changed: { ring: 'ring-watch', badge: 'bg-watch', icon: IconRefresh },
} satisfies Record<Mark['kind'], MarkLook>

// a can is a fraction of full, a magazine is a round count
const amountText = (amount: number): string => {
  return amount > 0 && amount < 1
    ? amount.toLocaleString(undefined, {
        style: 'percent',
        maximumFractionDigits: 0,
      })
    : amount.toLocaleString(undefined, { maximumFractionDigits: 1 })
}

const markText = (mark: Mark): string => {
  if (mark.kind === 'gained') return m.players_mark_gained()
  if (mark.kind === 'moved') return m.players_mark_moved()
  return mark.was === null
    ? m.players_mark_changed_unknown()
    : m.players_mark_changed({ was: amountText(mark.was) })
}

const QualityPips = ({ quality }: { quality: Quality }): JSX.Element => {
  return (
    <span className="absolute bottom-1 left-1 flex gap-0.5 rounded-sm bg-shade/75 px-1 py-[3px]">
      <span className="sr-only">{QUALITY_LABEL[quality]()}</span>
      {[1, 2, 3].map((level) => {
        return (
          <span
            key={level}
            aria-hidden="true"
            className={cn(
              'h-1 w-1.5 rounded-[1px]',
              level <= QUALITY_LEVEL[quality] ? 'bg-t1' : 'bg-t3'
            )}
          />
        )
      })}
    </span>
  )
}

interface TileProps {
  item: InventoryNode
  count?: number
  mark?: Mark
  lost?: boolean
}

const Tile = ({
  item,
  count = 1,
  mark,
  lost = false,
}: TileProps): JSX.Element => {
  const quality = itemQuality(item.itemId)
  const amount = amountOf(item)
  const round = loadedRound(item)
  const look = mark && MARK_LOOK[mark.kind]
  const Icon = look?.icon
  const title = [
    item.itemId,
    quality && QUALITY_LABEL[quality](),
    round && m.players_item_loaded({ round: readableId(round) }),
    mark && markText(mark),
  ]
    .filter(Boolean)
    .join('\n')
  return (
    <div title={title} className="w-[68px]">
      <div
        className={cn(
          'relative size-[68px] rounded-md',
          look && `ring-2 ${look.ring}`,
          lost && 'opacity-65 ring-2 ring-bad'
        )}
      >
        <ItemArt id={item.itemId} size={68} />
        {count > 1 && (
          <span className="absolute top-1 left-1 rounded-sm bg-shade/80 px-1 text-[12px] leading-[17px] font-semibold text-fg">
            ×{count}
          </span>
        )}
        {quality && <QualityPips quality={quality} />}
        {amount !== null && (
          <span className="absolute right-1 bottom-1 rounded-sm bg-shade/80 px-1 text-[12px] leading-[17px] font-medium text-fg">
            {amountText(amount)}
          </span>
        )}
        {look && Icon && (
          <span
            className={cn(
              'absolute -top-1.5 -right-1.5 grid size-[18px] place-items-center rounded-full text-ground',
              look.badge
            )}
          >
            <Icon size={12} stroke={3} />
            <span className="sr-only">{mark && markText(mark)}</span>
          </span>
        )}
      </div>
      <p className="mt-1 line-clamp-2 text-[12px] leading-[15px] text-muted [overflow-wrap:anywhere]">
        {itemName(item.itemId)}
      </p>
    </div>
  )
}

interface TilesProps {
  items: InventoryItem[]
  marks?: Map<number, Mark>
}

// an item that holds others, like a weapon with its attachments, shares one
// frame with them
const Tiles = ({ items, marks }: TilesProps): JSX.Element => {
  return (
    <>
      {stackItems(items, marks).map(({ item, count }) => {
        const tile = (
          <Tile item={item} count={count} mark={marks?.get(item.entityId)} />
        )
        return (
          <li key={item.entityId} className="max-w-full">
            {item.children.length === 0 ? (
              tile
            ) : (
              <div className="-my-1.5 flex gap-2 rounded-lg border border-line-2 bg-side p-1.5">
                {tile}
                <ul className="flex flex-wrap gap-2 border-l border-line-2 pl-2">
                  <Tiles items={item.children} marks={marks} />
                </ul>
              </div>
            )}
          </li>
        )
      })}
    </>
  )
}

interface WornRowProps {
  item: InventoryItem
  marks?: Map<number, Mark>
}

const WornRow = ({ item, marks }: WornRowProps): JSX.Element => {
  const [open, setOpen] = useState(true)
  const slotLabel = SLOT_LABEL[item.slot]
  const name = itemName(item.itemId)
  const quality = itemQuality(item.itemId)
  const amount = amountOf(item)
  const mark = marks?.get(item.entityId)
  const inside = countItems(item.children)
  return (
    <li className="grid gap-x-8 gap-y-3 border-b border-line py-3 nav:grid-cols-[240px_minmax(0,1fr)]">
      <div
        className="flex items-start gap-3"
        title={`${item.itemId}, ${m.players_inventory_slot({ slot: item.slot })}`}
      >
        <ItemArt
          id={item.itemId}
          size={56}
          className={cn(mark && `ring-2 ${MARK_LOOK[mark.kind].ring}`)}
        />
        <div className="min-w-0 flex-1 text-[13px] text-dim">
          {slotLabel && <p>{slotLabel()}</p>}
          <p className="text-[15px] leading-snug font-medium text-fg">{name}</p>
          <p className="flex flex-wrap gap-x-2">
            {quality && <span>{QUALITY_LABEL[quality]()}</span>}
            {amount !== null && <span>{amountText(amount)}</span>}
            {mark && <span className="text-fg">{markText(mark)}</span>}
          </p>
          {inside > 0 && (
            <button
              type="button"
              aria-expanded={open}
              aria-label={
                open
                  ? m.players_item_hide({ name })
                  : m.players_item_show({ name })
              }
              onClick={() => {
                setOpen(!open)
              }}
              className="-ml-1 inline-flex h-6 items-center gap-1 rounded-sm pr-1 text-muted transition-colors duration-150 hover:text-fg"
            >
              <IconChevronRight
                size={14}
                aria-hidden="true"
                className={cn(
                  'transition-transform duration-150 ease-out',
                  open && 'rotate-90'
                )}
              />
              {m.players_item_count({ count: inside })}
            </button>
          )}
        </div>
      </div>
      {inside > 0 && open && (
        <ul className="flex min-w-0 flex-wrap items-start gap-x-2.5 gap-y-3">
          <Tiles items={item.children} marks={marks} />
        </ul>
      )}
    </li>
  )
}

const DiffSummary = ({ diff }: { diff: InventoryDiff }): JSX.Element => {
  const { gained, lost, moved, changed } = countMarks(diff)
  const parts = [
    {
      count: gained,
      text: m.players_compare_gained({ count: gained }),
      tone: 'text-ok',
    },
    {
      count: lost,
      text: m.players_compare_lost({ count: lost }),
      tone: 'text-bad',
    },
    {
      count: moved,
      text: m.players_compare_moved({ count: moved }),
      tone: 'text-restarting',
    },
    {
      count: changed,
      text: m.players_compare_changed({ count: changed }),
      tone: 'text-watch',
    },
  ].filter((part) => {
    return part.count > 0
  })
  return (
    <p className="flex flex-wrap gap-x-4 text-[14px] font-medium">
      {parts.length === 0 && (
        <span className="text-muted">{m.players_compare_same()}</span>
      )}
      {parts.map((part) => {
        return (
          <span key={part.tone} className={part.tone}>
            {part.text}
          </span>
        )
      })}
    </p>
  )
}

interface Props {
  scope: SnapshotScope
}

export const InventoryTab = ({ scope }: Props): JSX.Element => {
  const history = useSnapshots(scope, 'inventory')
  const { entries } = history
  const [picked, setPicked] = useState<string | null>(null)
  // 'none', 'previous' or a snapshot id
  const [compare, setCompare] = useState('none')

  const timeline = useMemo((): TimelineEntry[] => {
    return entries.map((entry, index) => {
      const older = entries[index + 1]
      return {
        id: entry.id,
        takenAt: entry.takenAt,
        polled: entry.polled,
        change: older
          ? countMarks(diffInventory(older.data.nodes, entry.data.nodes))
          : null,
      }
    })
  }, [entries])

  // the newest until one is picked, also when the picked one folded into it
  const at = Math.max(
    0,
    entries.findIndex((entry) => {
      return entry.id === picked
    })
  )
  const shown = entries[at]
  const olderOnes = entries.slice(at + 1)
  const base =
    compare === 'previous'
      ? olderOnes[0]
      : olderOnes.find((entry) => {
          return entry.id === compare
        })
  const diff = useMemo(() => {
    return base && shown
      ? diffInventory(base.data.nodes, shown.data.nodes)
      : null
  }, [base, shown])
  const worn = useMemo(() => {
    return shown ? wornItems(shown.data.nodes) : []
  }, [shown])

  return (
    <section aria-label={m.players_tab_inventory()} className="space-y-4">
      <SnapshotBar scope={scope} history={history} takenAt={shown?.takenAt}>
        {shown && olderOnes.length > 0 && (
          <InlineSelect
            label={m.players_compare_label()}
            value={compare === 'previous' || base ? compare : 'none'}
            options={[
              { value: 'none', label: m.players_compare_none() },
              { value: 'previous', label: m.players_compare_previous() },
              ...olderOnes.map((entry) => {
                return { value: entry.id, label: dateTime(entry.takenAt) }
              }),
            ]}
            onChange={setCompare}
          />
        )}
        {shown && entries.length > 1 && (
          <SnapshotSteps
            entries={entries}
            selectedId={shown.id}
            onSelect={setPicked}
          />
        )}
      </SnapshotBar>
      {shown && (
        <>
          {entries.length > 1 && (
            <Timeline
              entries={timeline}
              selectedId={shown.id}
              onSelect={setPicked}
              hasOlder={history.hasOlder}
              loadingOlder={history.loadingOlder}
              onLoadOlder={history.loadOlder}
            />
          )}
          {diff && <DiffSummary diff={diff} />}
          {diff && base && diff.lost.length > 0 && (
            <section aria-labelledby="inventory-lost" className="space-y-2.5">
              <h2
                id="inventory-lost"
                className="text-[14px] font-medium text-bad"
              >
                {m.players_compare_lost_title({ time: dateTime(base.takenAt) })}
              </h2>
              <ul className="flex flex-wrap gap-x-2.5 gap-y-3">
                {stackItems(
                  diff.lost.map((node) => {
                    return { ...node, children: [] }
                  })
                ).map(({ item, count }) => {
                  return (
                    <li key={item.entityId}>
                      <Tile item={item} count={count} lost />
                    </li>
                  )
                })}
              </ul>
            </section>
          )}
          {worn.length === 0 ? (
            <EmptyState>{m.players_inventory_empty()}</EmptyState>
          ) : (
            <ul className="border-t border-line">
              {worn.map((item) => {
                return (
                  <WornRow
                    key={item.entityId}
                    item={item}
                    marks={diff?.marks}
                  />
                )
              })}
            </ul>
          )}
        </>
      )}
    </section>
  )
}
