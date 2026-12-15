import { describe, expect, it } from 'vitest'
import { itemArt, itemName, itemQuality } from '@/features/players/items'

describe('itemName', () => {
  it.each([
    ['mp5_low', 'MP5'],
    ['jeans_normal', 'Jeans normal'],
    ['5.45x39_mag_extended_low', '5.45x39 mag extended'],
    ['boots_nbc', 'Boots NBC'],
    ['4x_low', '4x'],
    ['hunter_low_fuel', 'Hunter low fuel'],
  ])('reads %s as %s', (id, name) => {
    expect(itemName(id)).toBe(name)
  })
})

describe('itemQuality', () => {
  it('reads the suffix and nothing else', () => {
    expect(itemQuality('iron_plate_ref')).toBe('ref')
    expect(itemQuality('gunpowder')).toBeNull()
  })
})

describe('itemArt', () => {
  it.each([
    ['mp5_low', '/items/mp5_low.webp'],
    ['5.45x39_low', '/items/5.45x39_box.webp'],
    ['5.7x28_high', '/items/5.7_box.webp'],
    ['7.62x54_ref', '/items/7.62x54_rounds_ref.webp'],
    ['5.45x39_mag_low', '/items/5.45x39_mag_low.webp'],
  ])('finds the picture of %s', (id, path) => {
    expect(itemArt(id)).toBe(path)
  })
})
