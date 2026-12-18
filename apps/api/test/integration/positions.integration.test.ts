import { randomUUIDv7 } from 'node:crypto'
import { setTimeout as sleep } from 'node:timers/promises'
import {
  desc,
  eq,
  organization,
  organizationSettings,
  playerPosition,
  playerSession,
  server,
  serverWorld,
} from '@ormod/database'
import type { FastifyInstance } from 'fastify'
import type { PlayerEntry } from 'ormod-rcon'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import {
  bootApp,
  setAppEnv,
  settle,
  startContainers,
} from '../helpers/integration.js'
import type { StubRcon } from '../helpers/stub-rcon.js'
import { stubFactory } from '../helpers/stub-rcon.js'

const STEAM = '76561198352900517'
const OTHER = '76561198000000002'
const TICKS_AT_EPOCH_MS = 62_135_596_800_000
const WIPE_ONE = 1_800_000_000_000
const WIPE_TWO = 1_800_100_000_000

const ticksOf = (ms: number) => {
  return (ms + TICKS_AT_EPOCH_MS) * 10_000
}

const entry = (
  steamId: string,
  location = { x: 1, y: 2, z: 3 },
  ready = true,
  vehicleId = 0
): PlayerEntry => {
  return {
    steamId,
    displayName: 'Alex',
    ip: '1.2.3.4',
    location,
    look: { x: 0, y: 0, z: 1 },
    vehicleId,
    ready,
  }
}

describe('player positions', () => {
  let app: FastifyInstance
  let organizationId = ''
  let quietOrganizationId = ''
  let counter = 0
  const stubs = stubFactory()

  const makeServer = async (
    organization = organizationId
  ): Promise<{ id: string; stub: StubRcon }> => {
    counter += 1
    const id = randomUUIDv7()
    const [row] = await app.db
      .insert(server)
      .values({
        id,
        organizationId: organization,
        name: `Positions ${counter}`,
        host: `positions${counter}.example.com`,
        port: 27_015,
        password: app.encrypter.encrypt('secret', id),
        enabled: false,
      })
      .returning()
    await app.rcon.create({ ...row!, enabled: true })
    const stub = stubs.latest(`positions${counter}.example.com`)!
    stub.handlers.set('getplayers', () => {
      return { players: [] }
    })
    stub.handlers.set('getserversettings', () => {
      return { WorldSeed: 'seed-a', ServerWipeTime: ticksOf(WIPE_ONE) }
    })
    return { id, stub }
  }
  const positions = (serverId: string) => {
    return app.db
      .select()
      .from(playerPosition)
      .where(eq(playerPosition.serverId, serverId))
      .orderBy(desc(playerPosition.recordedAt))
  }
  const sessions = (serverId: string) => {
    return app.db
      .select()
      .from(playerSession)
      .where(eq(playerSession.serverId, serverId))
  }
  const worlds = (serverId: string) => {
    return app.db
      .select()
      .from(serverWorld)
      .where(eq(serverWorld.serverId, serverId))
      .orderBy(serverWorld.wipedAt)
  }
  const polls = (stub: StubRcon) => {
    return stub.sent.filter((sent) => {
      return sent.cmd === 'getplayers'
    }).length
  }
  const join = (stub: StubRcon, id: string) => {
    stub.gameEvent(
      {
        name: 'player.join',
        steamId: STEAM,
        displayName: 'Alex',
        ip: '1.2.3.4',
      },
      id
    )
  }
  // answers getplayers by the number of calls since this was set
  const script = (
    stub: StubRcon,
    answer: (call: number) => PlayerEntry[] | Promise<PlayerEntry[]>
  ) => {
    let calls = 0
    stub.handlers.set('getplayers', async () => {
      const call = calls
      calls += 1
      return { players: await answer(call) }
    })
    return () => {
      return calls
    }
  }

  beforeAll(async () => {
    const containers = await startContainers()
    setAppEnv({
      DATABASE_URL: containers.databaseUrl,
      REDIS_URL: containers.redisUrl,
    })
    app = await bootApp({
      createRcon: stubs.createRcon,
      infoIntervalMs: 60_000,
      playersIntervalMs: 40,
    })
    organizationId = randomUUIDv7()
    await app.db.insert(organization).values({
      id: organizationId,
      name: 'Positions',
      slug: 'positions',
      createdAt: new Date(),
    })
    quietOrganizationId = randomUUIDv7()
    await app.db.insert(organization).values({
      id: quietOrganizationId,
      name: 'Quiet',
      slug: 'quiet',
      createdAt: new Date(),
    })
    await app.db.insert(organizationSettings).values({
      organizationId: quietOrganizationId,
      newAccountDays: 30,
      alertCount: 3,
      alertWindowDays: 7,
      positionIntervalSeconds: 0,
    })
  })

  afterAll(async () => {
    await app.close()
  })

  it('saves a row and reads a 17 digit steam id back exactly', async () => {
    const { id, stub } = await makeServer()
    stub.handlers.set('getplayers', () => {
      return {
        players: [
          entry(STEAM, { x: 10.4, y: -2.6, z: 3 }, true, 7),
          entry(OTHER, { x: 0, y: 0, z: 0 }),
        ],
      }
    })
    stub.becomeReady()
    await vi.waitFor(async () => {
      const [row] = await positions(id)
      expect(row?.steamIds).toEqual([BigInt(STEAM), BigInt(OTHER)])
      expect(row?.x).toEqual([10, 0])
      expect(row?.y).toEqual([-3, 0])
      expect(row?.z).toEqual([3, 0])
      expect(row?.px).toEqual([10.4, 0])
      expect(row?.py).toEqual([-2.6, 0])
      expect(row?.pz).toEqual([3, 0])
      expect(row?.lookX).toEqual([0, 0])
      expect(row?.lookZ).toEqual([1, 1])
      expect(row?.vehicleIds).toEqual([7, 0])
    })
  })

  it('saves positions from a game build without look and vehicle', async () => {
    const { id, stub } = await makeServer()
    const { look: _look, vehicleId: _vehicleId, ...old } = entry(STEAM)
    stub.handlers.set('getplayers', () => {
      return { players: [old] }
    })
    stub.becomeReady()
    await vi.waitFor(async () => {
      const [row] = await positions(id)
      expect(row?.steamIds).toEqual([BigInt(STEAM)])
      expect(row?.px).toEqual([1])
      expect(row?.lookX).toBeNull()
      expect(row?.vehicleIds).toBeNull()
    })
  })

  it('clamps a coordinate outside the smallint range', async () => {
    const { id, stub } = await makeServer()
    stub.handlers.set('getplayers', () => {
      return {
        players: [entry(STEAM, { x: 99_999, y: -99_999, z: 1.5e9 })],
      }
    })
    stub.becomeReady()
    await vi.waitFor(async () => {
      const [row] = await positions(id)
      expect(row?.x).toEqual([32_767])
      expect(row?.y).toEqual([-32_768])
      expect(row?.z).toEqual([32_767])
    })
  })

  it('skips players still loading and saves nothing for an empty server', async () => {
    const { id, stub } = await makeServer()
    const calls = script(stub, () => {
      return [entry(OTHER, undefined, false), entry('0')]
    })
    stub.becomeReady()
    await vi.waitFor(() => {
      expect(calls()).toBeGreaterThan(4)
    })
    await settle(app, stub)
    expect(await positions(id)).toHaveLength(0)
    expect(await sessions(id)).toHaveLength(0)
  })

  it('makes a new world for a new wipe time and reuses a known one', async () => {
    const { id, stub } = await makeServer()
    const players = () => {
      return { players: [entry(STEAM)] }
    }
    stub.handlers.set('getplayers', players)
    stub.becomeReady()
    await vi.waitFor(async () => {
      expect(await worlds(id)).toHaveLength(1)
    })
    const [first] = await worlds(id)
    expect(first).toMatchObject({ seed: 'seed-a' })
    expect(first?.wipedAt.getTime()).toBe(WIPE_ONE)

    stub.handlers.set('getserversettings', () => {
      return { WorldSeed: 'seed-a', ServerWipeTime: ticksOf(WIPE_TWO) }
    })
    stub.becomeReady()
    await vi.waitFor(async () => {
      expect(await worlds(id)).toHaveLength(2)
    })
    const [, second] = await worlds(id)
    await vi.waitFor(async () => {
      const [latest] = await positions(id)
      expect(latest?.worldId).toBe(second?.id)
    })

    stub.handlers.set('getserversettings', () => {
      return { WorldSeed: 'seed-a', ServerWipeTime: ticksOf(WIPE_ONE) }
    })
    stub.becomeReady()
    await vi.waitFor(async () => {
      const [latest] = await positions(id)
      expect(latest?.worldId).toBe(first?.id)
    })
    expect(await worlds(id)).toHaveLength(2)
  })

  it('saves with no world while settings fail, then picks it up', async () => {
    const { id, stub } = await makeServer()
    let failing = true
    stub.handlers.set('getserversettings', () => {
      if (failing) throw new Error('boom')
      return { WorldSeed: 7, ServerWipeTime: ticksOf(WIPE_ONE) }
    })
    stub.handlers.set('getplayers', () => {
      return { players: [entry(STEAM)] }
    })
    stub.becomeReady()
    await vi.waitFor(async () => {
      expect((await positions(id)).length).toBeGreaterThan(1)
    })
    expect(
      (await positions(id)).every((row) => {
        return row.worldId === null
      })
    ).toBe(true)

    failing = false
    await vi.waitFor(async () => {
      const [latest] = await positions(id)
      expect(latest?.worldId).not.toBeNull()
    })
    const [world] = await worlds(id)
    expect(world?.seed).toBe('7')
  })

  it('saves with no world when settings have no seed, asking once', async () => {
    const { id, stub } = await makeServer()
    stub.handlers.set('getserversettings', () => {
      return {}
    })
    stub.handlers.set('getplayers', () => {
      return { players: [entry(STEAM)] }
    })
    stub.becomeReady()
    await vi.waitFor(async () => {
      expect((await positions(id)).length).toBeGreaterThan(2)
    })
    expect(
      stub.sent.filter((sent) => {
        return sent.cmd === 'getserversettings'
      })
    ).toHaveLength(1)
    expect(await worlds(id)).toHaveLength(0)
  })

  it('opens a session for a missed join only after ten seconds', async () => {
    const { id, stub } = await makeServer()
    stub.becomeReady()
    await settle(app, stub)
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      const start = Date.now()
      const calls = script(stub, () => {
        return [entry(STEAM)]
      })
      await vi.waitFor(() => {
        expect(calls()).toBeGreaterThan(3)
      })
      expect(await sessions(id)).toHaveLength(0)
      vi.setSystemTime(start + 11_000)
      await vi.waitFor(async () => {
        const [session] = await sessions(id)
        expect(session).toMatchObject({ steamId: STEAM, inferred: true })
        expect(session?.leftAt).toBeNull()
        expect(session!.joinedAt.getTime()).toBeLessThan(start + 11_000)
      })
    } finally {
      vi.useRealTimers()
    }
  })

  it('closes a session for a missed leave only after ten seconds', async () => {
    const { id, stub } = await makeServer()
    stub.becomeReady()
    await settle(app, stub)
    stub.handlers.set('getplayers', () => {
      return { players: [entry(STEAM)] }
    })
    join(stub, 'join-1')
    await vi.waitFor(async () => {
      expect(await sessions(id)).toHaveLength(1)
    })
    vi.useFakeTimers({ toFake: ['Date'] })
    try {
      const start = Date.now()
      const calls = script(stub, () => {
        return []
      })
      await vi.waitFor(() => {
        expect(calls()).toBeGreaterThan(3)
      })
      expect((await sessions(id))[0]?.leftAt).toBeNull()
      vi.setSystemTime(start + 11_000)
      await vi.waitFor(async () => {
        const [session] = await sessions(id)
        expect(session?.leftAt).toBeInstanceOf(Date)
        expect(session?.inferred).toBe(true)
        expect(session!.leftAt!.getTime()).toBeGreaterThanOrEqual(
          session!.joinedAt.getTime()
        )
        expect(session!.leftAt!.getTime()).toBeLessThan(start + 11_000)
      })
    } finally {
      vi.useRealTimers()
    }
  })

  it('changes nothing for a single poll blip', async () => {
    const { id, stub } = await makeServer()
    stub.becomeReady()
    await settle(app, stub)
    stub.handlers.set('getplayers', () => {
      return { players: [entry(STEAM)] }
    })
    join(stub, 'join-1')
    await vi.waitFor(async () => {
      expect(await sessions(id)).toHaveLength(1)
    })
    // gone on every other poll, so no two in a row
    const calls = script(stub, (call) => {
      return call % 2 === 0 ? [] : [entry(STEAM)]
    })
    await vi.waitFor(() => {
      expect(calls()).toBeGreaterThan(6)
    })
    await settle(app, stub)
    const rows = await sessions(id)
    expect(rows).toHaveLength(1)
    expect(rows[0]?.leftAt).toBeNull()
    expect(rows[0]?.inferred).toBe(false)
  })

  it('ignores a listed player who was only seen every other poll', async () => {
    const { id, stub } = await makeServer()
    stub.becomeReady()
    await settle(app, stub)
    const calls = script(stub, (call) => {
      return call % 2 === 0 ? [entry(STEAM)] : []
    })
    await vi.waitFor(() => {
      expect(calls()).toBeGreaterThan(6)
    })
    await settle(app, stub)
    expect(await sessions(id)).toHaveLength(0)
  })

  it('keeps the session of a player who is still loading', async () => {
    const { id, stub } = await makeServer()
    stub.becomeReady()
    await settle(app, stub)
    stub.handlers.set('getplayers', () => {
      return { players: [entry(STEAM)] }
    })
    join(stub, 'join-1')
    await vi.waitFor(async () => {
      expect(await sessions(id)).toHaveLength(1)
    })
    const calls = script(stub, () => {
      return [entry(STEAM, undefined, false)]
    })
    await vi.waitFor(() => {
      expect(calls()).toBeGreaterThan(4)
    })
    await settle(app, stub)
    const rows = await sessions(id)
    expect(rows).toHaveLength(1)
    expect(rows[0]?.leftAt).toBeNull()
  })

  it('stops polling after the server disconnects', async () => {
    const { stub } = await makeServer()
    stub.becomeReady()
    await vi.waitFor(() => {
      expect(polls(stub)).toBeGreaterThan(2)
    })
    stub.drop()
    const after = polls(stub)
    await sleep(200)
    expect(polls(stub)).toBe(after)
  })

  describe('position interval setting', () => {
    const setSeconds = async (seconds: number) => {
      await app.db
        .update(organizationSettings)
        .set({ positionIntervalSeconds: seconds })
        .where(eq(organizationSettings.organizationId, quietOrganizationId))
      await app.rcon.reloadPlayersInterval(quietOrganizationId)
    }

    it('never polls at 0, starts without a reconnect and stops again', async () => {
      await setSeconds(0)
      const { stub } = await makeServer(quietOrganizationId)
      stub.becomeReady()
      await settle(app, stub)
      const onConnect = polls(stub)
      await sleep(200)
      expect(polls(stub)).toBe(onConnect)

      await setSeconds(1)
      await vi.waitFor(
        () => {
          expect(polls(stub)).toBeGreaterThan(onConnect + 1)
        },
        { timeout: 5000 }
      )

      await setSeconds(0)
      const after = polls(stub)
      await sleep(1500)
      expect(polls(stub)).toBe(after)
    })
  })
})
