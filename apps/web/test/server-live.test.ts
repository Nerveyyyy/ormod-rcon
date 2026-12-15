import { describe, expect, it } from 'vitest'
import { sidebarMode } from '@/components/layout/sidebar'
import type { ServerRow } from '@/features/home/server-rows'
import { SETTLE_MS, settleRanks, sortRows } from '@/features/home/server-rows'
import type { ServerInfo } from '@/features/servers/queries'
import { stripRichText } from '@/features/servers/rich-text'
import { applyLive } from '@/features/servers/use-server-stream'

const info = (fps: number, players = 10): ServerInfo => {
  return {
    players,
    maxPlayers: 100,
    fps,
    frameMs: 1000 / fps,
    targetFps: 60,
  } as ServerInfo
}

const online = { state: 'online', lastError: null } as const
const retrying = { state: 'retrying', lastError: 'refused' } as const

describe('applyLive', () => {
  it('keeps info while the server is online', () => {
    let live = applyLive({}, { type: 'status', serverId: 'a', status: online })
    live = applyLive(live, { type: 'info', serverId: 'a', info: info(60) })
    expect(live.a?.info?.fps).toBe(60)
  })

  it('ignores the last info the stream replays for an offline server', () => {
    let live = applyLive(
      {},
      { type: 'status', serverId: 'a', status: retrying }
    )
    live = applyLive(live, { type: 'info', serverId: 'a', info: info(60) })
    expect(live.a).toEqual({ status: retrying, info: null })
  })

  it('drops info when the server goes offline', () => {
    let live = applyLive({}, { type: 'info', serverId: 'a', info: info(60) })
    live = applyLive(live, { type: 'status', serverId: 'a', status: retrying })
    expect(live.a?.info).toBeNull()
  })
})

const row = (
  name: string,
  state: ServerRow['state'],
  fps?: number,
  players?: number
): ServerRow => {
  return {
    id: name,
    name,
    state,
    info: fps === undefined ? null : info(fps, players),
    maxPlayers: 100,
  }
}

describe('sortRows', () => {
  const rows = [
    row('Calm', 'online', 60, 40),
    row('Off', 'disabled'),
    row('Slow', 'online', 20, 5),
    row('Lost', 'retrying'),
    row('Locked', 'auth_failed'),
    row('Uneven', 'online', 45, 90),
    row('Dialing', 'connecting'),
  ]

  const names = (sorted: ServerRow[]): string[] => {
    return sorted.map((sorted) => {
      return sorted.name
    })
  }

  it('puts online first by health, then unreachable by name, then disabled', () => {
    expect(names(sortRows(rows, 'health'))).toEqual([
      'Slow',
      'Uneven',
      'Calm',
      'Dialing',
      'Locked',
      'Lost',
      'Off',
    ])
  })

  it('keeps online first under every sort', () => {
    for (const sort of ['name', 'players'] as const) {
      expect(names(sortRows(rows, sort)).slice(3)).toEqual([
        'Dialing',
        'Locked',
        'Lost',
        'Off',
      ])
    }
  })

  it('sorts by players, most first, then by name', () => {
    expect(names(sortRows(rows, 'players')).slice(0, 3)).toEqual([
      'Uneven',
      'Calm',
      'Slow',
    ])
  })

  it('sorts names with numbers in order', () => {
    const numbered = [row('EU10', 'online'), row('EU2', 'online')]
    expect(names(sortRows(numbered, 'name'))).toEqual(['EU2', 'EU10'])
  })
})

describe('stripRichText', () => {
  it('drops unity tags and extra spaces', () => {
    expect(
      stripRichText(
        '<color=#ff8800>BRAZEN</color>  <b>EU</b> | <size=12>PvP</size>'
      )
    ).toBe('BRAZEN EU | PvP')
  })

  it('leaves plain text alone', () => {
    expect(stripRichText('Brazen EU1')).toBe('Brazen EU1')
  })
})

describe('sidebarMode', () => {
  it('names the layout for each server count', () => {
    expect(sidebarMode(0)).toBe('list')
    expect(sidebarMode(1)).toBe('single')
    expect(sidebarMode(2)).toBe('list')
    expect(sidebarMode(7)).toBe('list')
    expect(sidebarMode(8)).toBe('dense')
    expect(sidebarMode(100)).toBe('dense')
  })
})

describe('settleRanks', () => {
  const row = (frameMs: number): ServerRow => {
    return {
      id: 'a',
      name: 'A',
      state: 'online',
      maxPlayers: 250,
      info: {
        players: 1,
        frameMs,
        targetFps: 120,
        fps: 100,
      } as ServerRow['info'],
    }
  }
  const BAD_MS = 40

  it('holds a new health band until it lasts 30 s', () => {
    const first = settleRanks(new Map(), [row(5)], 0)
    const rank = first.get('a')?.rank
    const flap = settleRanks(first, [row(BAD_MS)], 5_000)
    expect(flap.get('a')?.rank).toBe(rank)
    const back = settleRanks(flap, [row(5)], 10_000)
    expect(back.get('a')?.rank).toBe(rank)
    const bad = settleRanks(back, [row(BAD_MS)], 15_000)
    const held = settleRanks(bad, [row(BAD_MS)], 15_000 + SETTLE_MS)
    expect(held.get('a')?.rank).not.toBe(rank)
  })

  it('moves at once on a connection change', () => {
    const first = settleRanks(new Map(), [row(5)], 0)
    const down = settleRanks(
      first,
      [{ ...row(5), state: 'retrying', info: null }],
      1_000
    )
    expect(down.get('a')?.rank).toBe(1)
  })
})
