import { describe, expect, it } from 'vitest'
import { steamIdFilter } from '@/features/servers/logs/filters'
import { isSteamId } from '@/lib/steam-id'

describe('isSteamId', () => {
  it('accepts 17 digits', () => {
    expect(isSteamId('76561198012373595')).toBe(true)
  })

  it('rejects other lengths, letters and spaces', () => {
    expect(isSteamId('7656119801237359')).toBe(false)
    expect(isSteamId('765611980123735955')).toBe(false)
    expect(isSteamId('7656119801237359a')).toBe(false)
    expect(isSteamId(' 76561198012373595')).toBe(false)
  })
})

describe('steamIdFilter', () => {
  it('clears the filter on empty text', () => {
    expect(steamIdFilter('  ')).toBeUndefined()
  })

  it('keeps the filter while the ID is incomplete', () => {
    expect(steamIdFilter('7656')).toBeNull()
  })

  it('sets a complete ID, trimmed', () => {
    expect(steamIdFilter(' 76561198012373595 ')).toBe('76561198012373595')
  })
})
