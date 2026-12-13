import { describe, expect, it } from 'vitest'
import { flagReason } from '@/features/players/flag-reasons'
import type { PlayerProfile } from '@/features/players/queries'

const NOW = Date.parse('2026-12-13T12:00:00.000Z')

const profile = (overrides: Partial<PlayerProfile> = {}): PlayerProfile => {
  return {
    steamId: '76561198000000001',
    name: 'Kestrel',
    firstSeenAt: '2026-12-01T00:00:00.000Z',
    lastSeenAt: '2026-12-13T00:00:00.000Z',
    online: false,
    onlineServerIds: [],
    flags: [],
    counts: {
      sessions: 0,
      kills: 0,
      deaths: 0,
      chatMessages: 0,
      anticheatAlerts: 0,
    },
    sessions: [],
    names: [],
    ips: [],
    steamProfile: null,
    bans: [],
    ...overrides,
  }
}

const steam = {
  accountCreatedAt: null,
  profileVisibility: null,
  vacBanned: null,
  vacBanCount: null,
  gameBanCount: null,
  communityBanned: null,
  economyBan: null,
  lastBanAt: null,
}

const ipInfo = {
  country: null,
  countryCode: null,
  region: null,
  city: null,
  isp: null,
  org: null,
  asn: null,
  proxy: null,
  hosting: null,
  mobile: null,
}

describe('flagReason', () => {
  it('gives the Steam account age in days', () => {
    const reason = flagReason('new_account', {
      profile: profile({
        steamProfile: {
          ...steam,
          accountCreatedAt: '2026-12-01T12:00:00.000Z',
        },
      }),
      now: NOW,
    })
    expect(reason).toBe('Steam account 12 days old')
  })

  it('says the age is unknown without a creation date', () => {
    expect(flagReason('new_account', { profile: profile(), now: NOW })).toBe(
      'Steam account age unknown'
    )
  })

  it('counts VAC and game bans', () => {
    const reason = flagReason('game_bans', {
      profile: profile({
        steamProfile: { ...steam, vacBanned: true, gameBanCount: 2 },
      }),
    })
    expect(reason).toBe('Steam shows 1 VAC and 2 game bans')
  })

  it('names the latest IP for a VPN', () => {
    const reason = flagReason('vpn', {
      profile: profile({
        ips: [
          {
            ip: '10.0.0.1',
            firstSeenAt: '2026-12-01T00:00:00.000Z',
            lastSeenAt: '2026-12-02T00:00:00.000Z',
            info: null,
          },
          {
            ip: '10.0.0.2',
            firstSeenAt: '2026-12-03T00:00:00.000Z',
            lastSeenAt: '2026-12-12T00:00:00.000Z',
            info: { ...ipInfo, proxy: true },
          },
        ],
      }),
    })
    expect(reason).toBe('Latest IP 10.0.0.2 is a VPN or proxy')
  })

  it('uses the community thresholds for anticheat', () => {
    const reason = flagReason('anticheat', {
      profile: profile(),
      community: { alertCount: 3, alertWindowDays: 7 },
    })
    expect(reason).toBe('3 or more anticheat alerts in the last 7 days')
  })

  it('shows the watch reason', () => {
    const reason = flagReason('watched', {
      profile: profile(),
      watch: {
        steamId: '76561198000000001',
        reason: 'Spawn camping',
        serverIds: [],
        addedByUserId: null,
        createdAt: '2026-12-10T00:00:00.000Z',
      },
    })
    expect(reason).toBe('Spawn camping')
  })
})
