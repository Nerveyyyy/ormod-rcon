import { describe, expect, it } from 'vitest'
import type { PlayerTeam } from '@/features/players/queries'
import { matesAt, teamHistory } from '@/features/players/team-history'

const ME = 'me'

const member = (
  steamId: string,
  leftAt: string | null = null
): PlayerTeam['members'][number] => {
  return {
    id: `${steamId}-${leftAt ?? 'open'}`,
    steamId,
    name: steamId.toUpperCase(),
    joinedAt: '2026-12-01T10:00:00.000Z',
    leftAt,
    inferred: false,
  }
}

const team = (
  id: string,
  over: Partial<PlayerTeam>,
  ...members: PlayerTeam['members']
): PlayerTeam => {
  return {
    id,
    teamId: id,
    leaderSteamId: ME,
    joinedAt: '2026-12-01T10:00:00.000Z',
    leftAt: null,
    disbandedAt: null,
    inferred: false,
    members,
    ...over,
  }
}

describe('teamHistory', () => {
  it('splits the current team into who is here and who left', () => {
    const history = teamHistory(
      [
        team(
          't1',
          {},
          member(ME),
          member('a'),
          member('b', '2026-12-02T10:00:00.000Z'),
          member('b')
        ),
      ],
      ME
    )
    expect(
      history.here.map((item) => {
        return item.id
      })
    ).toEqual([`${ME}-open`, 'a-open', 'b-open'])
    expect(
      history.left.map((item) => {
        return item.id
      })
    ).toEqual(['b-2026-12-02T10:00:00.000Z'])
    expect(history.past).toEqual([])
  })

  it('lists each past teammate once without the player', () => {
    const left = '2026-12-03T10:00:00.000Z'
    const [only] = teamHistory(
      [
        team(
          't1',
          { leaderSteamId: 'a', leftAt: left },
          member(ME, left),
          member('a', left),
          member('b', '2026-12-02T10:00:00.000Z'),
          member('b', left)
        ),
      ],
      ME
    ).past
    expect(
      only?.mates.map((mate) => {
        return mate.steamId
      })
    ).toEqual(['a', 'b'])
  })

  it('tells a disbanded team from one the player left', () => {
    const left = '2026-12-03T10:00:00.000Z'
    const { past, current } = teamHistory(
      [
        team('t2', { leftAt: left, disbandedAt: left }, member(ME, left)),
        team(
          't1',
          { leftAt: left, disbandedAt: '2026-12-09T10:00:00.000Z' },
          member(ME, left),
          member('a')
        ),
      ],
      ME
    )
    expect(current).toBeUndefined()
    expect(
      past.map((item) => {
        return item.disbanded
      })
    ).toEqual([true, false])
    expect(past[0]?.mates).toEqual([])
  })
})

describe('matesAt', () => {
  const left = '2026-12-02T10:00:00.000Z'
  const items = [
    team('now', { joinedAt: '2026-12-03T10:00:00.000Z' }, member(ME)),
    team(
      'before',
      { leftAt: left },
      member(ME, left),
      member('a', '2026-12-01T12:00:00.000Z'),
      member('b')
    ),
  ]
  const idsAt = (at: number): string[] => {
    return matesAt(items, ME, at).map((item) => {
      return item.steamId
    })
  }

  it('lists who was in the team at that moment', () => {
    expect(idsAt(Date.parse('2026-12-01T11:00:00.000Z'))).toEqual(['a', 'b'])
    expect(idsAt(Date.parse('2026-12-01T13:00:00.000Z'))).toEqual(['b'])
  })

  it('has nobody outside a team', () => {
    expect(idsAt(Date.parse('2026-11-30T10:00:00.000Z'))).toEqual([])
    expect(idsAt(Date.parse('2026-12-02T12:00:00.000Z'))).toEqual([])
    expect(idsAt(Number.POSITIVE_INFINITY)).toEqual([])
  })
})
