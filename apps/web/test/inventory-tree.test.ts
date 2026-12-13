import { describe, expect, it } from 'vitest'
import { inventoryTree } from '@/features/players/inventory-tree'

const node = (entityId: number, parentId: number, slot: number) => {
  return { entityId, parentId, slot, itemId: `item${entityId}`, tags: [] }
}

describe('inventoryTree', () => {
  it('nests nodes by parentId and orders each level by slot', () => {
    const tree = inventoryTree([
      node(3, 1, 1),
      node(1, 999, 0),
      node(2, 1, 0),
      node(4, 2, 0),
      node(5, 999, -1),
    ])
    expect(
      tree.map((item) => {
        return item.entityId
      })
    ).toEqual([5, 1])
    const bag = tree[1]
    expect(
      bag?.children.map((item) => {
        return item.entityId
      })
    ).toEqual([2, 3])
    expect(bag?.children[0]?.children[0]?.entityId).toBe(4)
  })

  it('treats a node pointing at itself as a root', () => {
    expect(inventoryTree([node(7, 7, 0)])).toHaveLength(1)
  })

  it('returns nothing for an empty inventory', () => {
    expect(inventoryTree([])).toEqual([])
  })
})
