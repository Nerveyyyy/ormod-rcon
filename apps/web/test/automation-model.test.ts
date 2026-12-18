import { describe, expect, it } from 'vitest'
import {
  cronWords,
  emptyValues,
  everyLabel,
  jobFromValues,
  settingValue,
  timeNumber,
  timeText,
  timingFromValues,
} from '@/features/automation/schedule-model'
import {
  emptyValues as emptyWebhookValues,
  FLAGS,
  isDiscordWebhook,
  KINDS,
  kindFromValues,
  kindLabel,
  toValues,
} from '@/features/automation/webhook-model'

describe('everyLabel', () => {
  it('picks the largest whole unit', () => {
    expect(everyLabel(30 * 60_000)).toBe('Every 30 min')
    expect(everyLabel(90 * 60_000)).toBe('Every 90 min')
    expect(everyLabel(2 * 3_600_000)).toBe('Every 2 hours')
    expect(everyLabel(24 * 3_600_000)).toBe('Every day')
    expect(everyLabel(60_000)).toBe('Every minute')
  })
})

describe('cronWords', () => {
  it('names the simple patterns', () => {
    expect(cronWords('0 6 * * *')).toBe('Every day at 06:00')
    expect(cronWords('*/15 * * * *')).toBe('Every 15 min')
    expect(cronWords('0 */6 * * *')).toBe('Every 6 hours')
    expect(cronWords('0 * * * *')).toBe('Every hour')
    expect(cronWords('30 18 * * 1-5')).toBe('Every weekday at 18:30')
    expect(cronWords('0 12 * * 1')).toBe('Every Monday at 12:00')
    expect(cronWords('0 12 * * 1,3')).toBe('Every Mon, Wed at 12:00')
    expect(cronWords('0 4 1 * *')).toBe('Day 1 of every month at 04:00')
  })

  it('returns null for what it cannot read', () => {
    expect(cronWords('0 0 1 6 *')).toBeNull()
    expect(cronWords('5-10 * * * *')).toBeNull()
    expect(cronWords('0 0 * * MON')).toBeNull()
    expect(cronWords('nonsense')).toBeNull()
  })
})

describe('time and setting values', () => {
  it('converts between HH:MM and the game number', () => {
    expect(timeNumber('06:30')).toBe(630)
    expect(timeText(630)).toBe('06:30')
  })

  it('types a setting value', () => {
    expect(settingValue('true')).toBe(true)
    expect(settingValue('0.5')).toBe(0.5)
    expect(settingValue('Brazen')).toBe('Brazen')
  })
})

describe('jobFromValues', () => {
  const base = { ...emptyValues(), steamId: '76561198012373595' }

  it('maps each action to its params', () => {
    expect(
      jobFromValues({ ...base, action: 'announce', message: ' Hi ' })
    ).toEqual({ action: 'announce', params: { message: 'Hi' } })
    expect(
      jobFromValues({ ...base, action: 'set_weather', weather: 'stormy' })
    ).toEqual({ action: 'set_weather', params: { weather: 'stormy' } })
    expect(
      jobFromValues({
        ...base,
        action: 'update_settings',
        setting: 'A',
        value: '2',
      })
    ).toEqual({ action: 'update_settings', params: { setting: 'A', value: 2 } })
    expect(
      jobFromValues({ ...base, action: 'kick_player', reason: '' })
    ).toEqual({
      action: 'kick_player',
      params: { steamId: '76561198012373595' },
    })
    expect(
      jobFromValues({
        ...base,
        action: 'teleport_player',
        to: '76561198000000001',
      })
    ).toEqual({
      action: 'teleport_player',
      params: {
        steamId: '76561198012373595',
        to: { steamId: '76561198000000001' },
      },
    })
    expect(jobFromValues({ ...base, action: 'shutdown' })).toEqual({
      action: 'shutdown',
      params: {},
    })
  })
})

describe('timingFromValues', () => {
  it('sends all four fields with the unused ones null', () => {
    expect(
      timingFromValues({
        ...emptyValues(),
        timing: 'every',
        everyAmount: '2',
        everyUnit: 'hours',
      })
    ).toEqual({ runAt: null, pattern: null, tz: null, everyMs: 7_200_000 })
    expect(
      timingFromValues({
        ...emptyValues(),
        timing: 'cron',
        pattern: ' 0 6 * * * ',
        tz: '',
      })
    ).toEqual({ runAt: null, pattern: '0 6 * * *', tz: null, everyMs: null })
  })
})

describe('isDiscordWebhook', () => {
  it('accepts only a Discord webhook address', () => {
    expect(isDiscordWebhook('https://discord.com/api/webhooks/1/abc')).toBe(
      true
    )
    expect(isDiscordWebhook('http://discord.com/api/webhooks/1/abc')).toBe(
      false
    )
    expect(isDiscordWebhook('https://example.com/api/webhooks/1/abc')).toBe(
      false
    )
    expect(isDiscordWebhook('https://discord.com/other')).toBe(false)
  })
})

describe('command webhook', () => {
  it('lists the kind with its label', () => {
    expect(KINDS).toContain('command')
    expect(kindLabel('command')).toBe('In-game command')
  })

  it('round-trips the command list', () => {
    const webhook = {
      id: 'w',
      name: 'Admins',
      enabled: true,
      serverIds: [],
      createdAt: '2026-01-01T00:00:00.000Z',
      updatedAt: '2026-01-01T00:00:00.000Z',
      kind: 'command' as const,
      options: { commands: ['spawn', 'godmode'] },
    }
    const values = toValues(webhook)
    expect(values.commands).toEqual(['spawn', 'godmode'])
    expect(kindFromValues(values)).toEqual({
      kind: 'command',
      options: { commands: ['spawn', 'godmode'] },
    })
    expect(
      kindFromValues({ ...emptyWebhookValues(), kind: 'command' })
    ).toEqual({ kind: 'command', options: { commands: [] } })
  })
})

describe('FLAGS', () => {
  it('keeps the form order', () => {
    expect(FLAGS).toEqual([
      'game_bans',
      'shared_ip_with_banned',
      'shared_base_with_banned',
      'anticheat',
      'vpn',
      'new_account',
      'private_profile',
      'watched',
    ])
  })
})
