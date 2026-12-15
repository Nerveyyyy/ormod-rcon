import { describe, expect, it } from 'vitest'
import { playerMenuItems } from '@/features/players/player-actions'

const labels = (options: Parameters<typeof playerMenuItems>[0]): string[] => {
  return playerMenuItems(options, () => {
    // the labels are all this test reads
  }).map((item) => {
    return item.label
  })
}

const none = {
  online: false,
  watched: false,
  canOperate: false,
  canWatch: false,
  canBan: false,
}

describe('playerMenuItems', () => {
  it('gives a member nothing to do on a profile', () => {
    expect(labels({ ...none, online: true })).toEqual([])
  })

  it('offers game commands only while the player is online', () => {
    const offline = labels({ ...none, canOperate: true, canWatch: true })
    expect(offline).toEqual(['Watch'])
    const online = labels({
      ...none,
      online: true,
      canOperate: true,
      canWatch: true,
    })
    expect(online).toEqual(['Message', 'Kick', 'Teleport', 'Unstuck', 'Watch'])
  })

  it('keeps watching apart from the game commands', () => {
    expect(labels({ ...none, online: true, canWatch: true })).toEqual(['Watch'])
    expect(labels({ ...none, online: true, canOperate: true })).toEqual([
      'Message',
      'Kick',
      'Teleport',
      'Unstuck',
    ])
  })

  it('swaps watch for edit and unwatch on a watched player', () => {
    expect(labels({ ...none, watched: true, canWatch: true })).toEqual([
      'Edit watch',
      'Unwatch',
    ])
  })

  it('puts ban last, as a danger item, for a role that may ban', () => {
    const items = playerMenuItems({ ...none, canBan: true }, () => {
      // not selected here
    })
    expect(items.at(-1)).toMatchObject({ label: 'Ban', danger: true })
  })

  it('links a list row to the profile first', () => {
    expect(labels({ ...none, withProfile: true })).toEqual(['View profile'])
  })
})
