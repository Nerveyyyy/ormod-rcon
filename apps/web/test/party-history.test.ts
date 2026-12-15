import { describe, expect, it } from 'vitest'
import { partyHistory } from '@/features/players/party-history'

const snapshot = (since: string, ...members: string[]) => {
  return {
    since,
    data: {
      parties:
        members.length === 0
          ? []
          : [
              {
                leaderSteamId: members[0] ?? '',
                members: members.map((steamId) => {
                  return { steamId, displayName: steamId }
                }),
              },
            ],
    },
  }
}

describe('partyHistory', () => {
  it('dates current and previous members from the snapshots', () => {
    const mates = partyHistory([
      snapshot('t5', 'a', 'b'),
      snapshot('t4', 'a', 'b', 'c'),
      snapshot('t3', 'a', 'c'),
      snapshot('t2', 'a', 'b'),
      snapshot('t1', 'a'),
    ])
    const dates = mates.map(({ steamId, since, until }) => {
      return { steamId, since, until }
    })
    expect(dates).toEqual([
      { steamId: 'a', since: 't1', until: null },
      // left once and came back, so the count starts again
      { steamId: 'b', since: 't4', until: null },
      { steamId: 'c', since: 't3', until: 't5' },
    ])
  })

  it('ends everyone when the party is gone', () => {
    const mates = partyHistory([snapshot('t2'), snapshot('t1', 'a')])
    expect(mates).toMatchObject([{ steamId: 'a', since: 't1', until: 't2' }])
  })
})
