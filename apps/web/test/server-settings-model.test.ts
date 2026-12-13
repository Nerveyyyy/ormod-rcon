import { describe, expect, it } from 'vitest'
import {
  categoryOf,
  changedKeys,
  display,
  labelOf,
  matches,
  ticksToMs,
} from '@/features/servers/settings/model'

describe('categoryOf', () => {
  it.each([
    ['WorldName', 'general'],
    ['MaxPlayers', 'general'],
    ['PlayerMaxHealth', 'players'],
    ['HeavyBleedDamagePercentage', 'players'],
    ['StartingItems', 'players'],
    ['OverallLootModifier', 'loot'],
    ['WoodGatherRate', 'loot'],
    ['WorldRobotDensity', 'robots'],
    ['NightAttackDifficultyMultiplier', 'robots'],
    ['PoweredMachineProductionRate', 'machines'],
    ['NightDuration', 'time'],
    ['LightningMinIntervall', 'time'],
    ['QuestRewardModifier', 'trade'],
    ['MinimumStartRandomQuestTime', 'trade'],
    ['WorldOvergrowth', 'world'],
    ['TundraLootStage', 'world'],
    ['GoldDistribution', 'world'],
  ])('puts %s under %s', (key, category) => {
    expect(categoryOf(key)).toBe(category)
  })

  it('falls back to other for an unknown key', () => {
    expect(categoryOf('SomethingNewInTheNextPatch')).toBe('other')
  })
})

describe('labelOf', () => {
  it.each([
    ['PlayerMaxHealth', 'Player max health'],
    ['PlayerXPCollected', 'Player XP collected'],
    ['PVPZoneStartRadius', 'PVP zone start radius'],
    ['WorldName', 'World name'],
  ])('splits %s', (key, label) => {
    expect(labelOf(key)).toBe(label)
  })
})

describe('ticksToMs', () => {
  it('reads .NET ticks as epoch time', () => {
    expect(ticksToMs(621_355_968_000_000_000)).toBe(0)
    expect(ticksToMs(621_355_968_000_000_000 + 10_000 * 86_400_000)).toBe(
      86_400_000
    )
  })
})

describe('display', () => {
  it('rounds float noise to three places', () => {
    expect(display(0.4000000059604645)).toBe('0.4')
    expect(display(12)).toBe('12')
  })
})

describe('changedKeys', () => {
  const original = {
    WorldOvergrowth: 0.4000000059604645,
    MaxPlayers: 250,
    IsHardcore: false,
    WorldName: 'Brazen',
  }

  it('returns only the edited keys, parsed to the original type', () => {
    expect(
      changedKeys(original, {
        WorldOvergrowth: '0.5',
        MaxPlayers: '250',
        IsHardcore: true,
        WorldName: 'Brazen',
      })
    ).toEqual({ WorldOvergrowth: 0.5, IsHardcore: true })
  })

  it('treats the untouched display value as unchanged', () => {
    expect(changedKeys(original, { WorldOvergrowth: '0.4' })).toEqual({})
  })

  it('skips empty and invalid numbers', () => {
    expect(changedKeys(original, { MaxPlayers: '' })).toEqual({})
    expect(changedKeys(original, { MaxPlayers: 'abc' })).toEqual({})
  })
})

describe('matches', () => {
  it('finds a key by label words or raw key', () => {
    expect(matches('PlayerMaxHealth', 'max health')).toBe(true)
    expect(matches('PlayerMaxHealth', 'playermax')).toBe(true)
    expect(matches('PlayerMaxHealth', 'robot')).toBe(false)
  })
})
