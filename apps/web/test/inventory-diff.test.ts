import { describe, expect, it } from 'vitest'
import type { InventoryNode } from '@/features/players/inventory-tree'
import {
  countMarks,
  diffInventory,
  stackItems,
  wornItems,
} from '@/features/players/inventory-tree'

const node = (
  entityId: number,
  parentId: number,
  slot: number,
  tags: Record<string, string> = {},
  itemId = `item${entityId}`
): InventoryNode => {
  return {
    entityId,
    parentId,
    slot,
    itemId,
    tags: Object.entries(tags).map(([key, value]) => {
      return { key, value }
    }),
  }
}

const character = (entityId: number): InventoryNode => {
  return node(entityId, 76_561, 0, {}, 'Player_Character')
}

describe('wornItems', () => {
  it('leaves the character out and orders the slots from head to backpack', () => {
    const worn = wornItems([
      character(1),
      node(2, 1, 8),
      node(3, 1, 1),
      node(4, 1, 6),
      node(5, 1, 5),
      node(6, 1, 7),
      node(7, 1, 2),
      node(8, 2, 0),
    ])
    expect(
      worn.map((item) => {
        return item.slot
      })
    ).toEqual([5, 2, 1, 6, 7, 8])
    expect(worn.at(-1)?.children).toHaveLength(1)
  })

  it('returns nothing for a player who carries nothing', () => {
    expect(wornItems([character(1)])).toEqual([])
  })
})

describe('diffInventory', () => {
  it('marks gained, lost, moved and changed items', () => {
    const diff = diffInventory(
      [
        character(1),
        node(2, 1, 8),
        node(3, 2, 0, { StoragePosition: '0,0,0' }),
        node(4, 2, 0, { CommodityItem: '60' }),
        node(5, 2, 1),
      ],
      [
        character(1),
        node(2, 1, 8),
        node(3, 2, 0, { StoragePosition: '1,0,0' }),
        node(4, 2, 0, { CommodityItem: '45' }),
        node(6, 2, 1),
      ]
    )
    expect([...diff.marks]).toEqual([
      [3, { kind: 'moved' }],
      [4, { kind: 'changed', was: 60 }],
      [6, { kind: 'gained' }],
    ])
    expect(countMarks(diff)).toEqual({
      gained: 1,
      lost: 1,
      moved: 1,
      changed: 1,
    })
  })

  it('keeps a worn item in place across a new character entity', () => {
    const diff = diffInventory(
      [character(1), node(2, 1, 8)],
      [character(9), node(2, 9, 8)]
    )
    expect(diff.marks.size).toBe(0)
    expect(diff.lost).toEqual([])
  })
})

describe('stackItems', () => {
  it('stacks identical loose items and keeps different amounts apart', () => {
    const items = wornItems([
      node(1, 0, 0, { CommodityItem: '30' }, 'mag'),
      node(2, 0, 0, { CommodityItem: '30' }, 'mag'),
      node(3, 0, 0, { CommodityItem: '12' }, 'mag'),
    ])
    expect(
      stackItems(items).map((stack) => {
        return stack.count
      })
    ).toEqual([2, 1])
    expect(stackItems(items, new Map([[2, { kind: 'gained' }]]))).toHaveLength(
      3
    )
  })
})
