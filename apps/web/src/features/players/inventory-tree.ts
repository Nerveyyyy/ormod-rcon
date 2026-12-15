import type { Snapshots } from './queries'

export type InventoryNode = Snapshots['inventory']['data']['nodes'][number]

export interface InventoryItem extends InventoryNode {
  children: InventoryItem[]
}

const CHARACTER = 'Player_Character'
// head, torso, legs, then the slots without a known name, belt and backpack
const SLOT_ORDER: Record<number, number> = { 5: 0, 2: 1, 1: 2, 7: 4, 8: 5 }

// The game sends a flat list linked by parentId. A node whose parent is not
// in the list (the player, or 0) is a root.
export const inventoryTree = (nodes: InventoryNode[]): InventoryItem[] => {
  const items = new Map<number, InventoryItem>()
  for (const node of nodes) items.set(node.entityId, { ...node, children: [] })
  const roots: InventoryItem[] = []
  for (const item of items.values()) {
    const parent =
      item.parentId === item.entityId ? undefined : items.get(item.parentId)
    if (parent) parent.children.push(item)
    else roots.push(item)
  }
  const bySlot = (list: InventoryItem[]): InventoryItem[] => {
    list.sort((a, b) => {
      return a.slot - b.slot
    })
    for (const item of list) bySlot(item.children)
    return list
  }
  return bySlot(roots)
}

// what sits in the player's own slots, the character entity left out
export const wornItems = (nodes: InventoryNode[]): InventoryItem[] => {
  return inventoryTree(nodes)
    .flatMap((root) => {
      return root.itemId === CHARACTER ? root.children : [root]
    })
    .sort((a, b) => {
      return (
        (SLOT_ORDER[a.slot] ?? 3) - (SLOT_ORDER[b.slot] ?? 3) || a.slot - b.slot
      )
    })
}

export const countItems = (items: InventoryItem[]): number => {
  return items.reduce((total, item) => {
    return total + 1 + countItems(item.children)
  }, 0)
}

const tagOf = (node: InventoryNode, key: string): string | undefined => {
  return node.tags.find((tag) => {
    return tag.key === key
  })?.value
}

// rounds in a magazine, or how full a can is as a fraction
export const amountOf = (node: InventoryNode): number | null => {
  const raw = tagOf(node, 'CommodityItem')
  if (raw === undefined || raw.trim() === '') return null
  const amount = Number(raw)
  return Number.isFinite(amount) ? amount : null
}

export const loadedRound = (node: InventoryNode): string | null => {
  return tagOf(node, 'CurrentBullet') || null
}

export type Mark =
  | { kind: 'gained' }
  | { kind: 'moved' }
  | { kind: 'changed'; was: number | null }

export interface InventoryDiff {
  // by entity id, for the items of the newer snapshot
  marks: Map<number, Mark>
  lost: InventoryNode[]
}

const byId = (nodes: InventoryNode[]): Map<number, InventoryNode> => {
  return new Map(
    nodes
      .filter((node) => {
        return node.itemId !== CHARACTER
      })
      .map((node) => {
        return [node.entityId, node]
      })
  )
}

// A respawn gives the player a new character entity, so a worn item counts as
// in the same place whichever character holds it.
const placeOf = (
  node: InventoryNode,
  items: Map<number, InventoryNode>
): string => {
  const parent = items.has(node.parentId) ? node.parentId : 'worn'
  return `${parent}:${node.slot}:${tagOf(node, 'StoragePosition') ?? ''}`
}

export const diffInventory = (
  older: InventoryNode[],
  newer: InventoryNode[]
): InventoryDiff => {
  const before = byId(older)
  const after = byId(newer)
  const marks = new Map<number, Mark>()
  for (const [id, node] of after) {
    const old = before.get(id)
    if (!old) marks.set(id, { kind: 'gained' })
    else if (amountOf(old) !== amountOf(node)) {
      marks.set(id, { kind: 'changed', was: amountOf(old) })
    } else if (placeOf(old, before) !== placeOf(node, after)) {
      marks.set(id, { kind: 'moved' })
    }
  }
  return {
    marks,
    lost: [...before.values()].filter((node) => {
      return !after.has(node.entityId)
    }),
  }
}

export const countMarks = (
  diff: InventoryDiff
): Record<Mark['kind'] | 'lost', number> => {
  const counts = { gained: 0, moved: 0, changed: 0, lost: diff.lost.length }
  for (const mark of diff.marks.values()) counts[mark.kind] += 1
  return counts
}

export interface Stack {
  item: InventoryItem
  count: number
}

// identical loose items share one tile with a count
export const stackItems = (
  items: InventoryItem[],
  marks?: Map<number, Mark>
): Stack[] => {
  const stacks = new Map<string, Stack>()
  for (const item of items) {
    const mark = marks?.get(item.entityId)
    const key =
      item.children.length > 0
        ? String(item.entityId)
        : JSON.stringify([
            item.itemId,
            amountOf(item),
            loadedRound(item),
            mark ?? null,
          ])
    const stack = stacks.get(key)
    if (stack) stack.count += 1
    else stacks.set(key, { item, count: 1 })
  }
  return [...stacks.values()]
}
