import type { Snapshots } from './queries'

type Node = Snapshots['inventory']['data']['nodes'][number]

export interface InventoryItem extends Node {
  children: InventoryItem[]
}

// The game sends a flat list linked by parentId. A node whose parent is not
// in the list (the player, or 0) is a root.
export const inventoryTree = (nodes: Node[]): InventoryItem[] => {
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
