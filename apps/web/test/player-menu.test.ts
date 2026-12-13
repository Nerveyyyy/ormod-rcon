import { describe, expect, it } from 'vitest'
import { playerMenuItems } from '@/features/players/player-actions'

const labels = (options: Parameters<typeof playerMenuItems>[0]): string[] => {
  return playerMenuItems(options, () => {
    // the labels are all this test reads
  }).map((item) => {
    return item.label
  })
}

describe('playerMenuItems', () => {
  it('gives a member nothing to do on a profile', () => {
    expect(
      labels({ online: true, watched: false, canOperate: false, canBan: false })
    ).toEqual([])
  })

  it('offers game commands only while the player is online', () => {
    const offline = labels({
      online: false,
      watched: false,
      canOperate: true,
      canBan: false,
    })
    expect(offline).toEqual(['Watch'])
    const online = labels({
      online: true,
      watched: false,
      canOperate: true,
      canBan: false,
    })
    expect(online).toEqual(['Message', 'Kick', 'Teleport to player', 'Watch'])
  })

  it('swaps watch for edit and unwatch on a watched player', () => {
    expect(
      labels({ online: false, watched: true, canOperate: true, canBan: false })
    ).toEqual(['Edit watch', 'Unwatch'])
  })

  it('puts ban last, as a danger item, for a role that may ban', () => {
    const items = playerMenuItems(
      { online: false, watched: false, canOperate: false, canBan: true },
      () => {
        // not selected here
      }
    )
    expect(items.at(-1)).toMatchObject({ label: 'Ban', danger: true })
  })

  it('links a list row to the profile first', () => {
    expect(
      labels({
        online: false,
        watched: false,
        canOperate: false,
        canBan: false,
        withProfile: true,
      })
    ).toEqual(['View profile'])
  })
})
