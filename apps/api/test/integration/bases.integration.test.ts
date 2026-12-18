import { and, base, baseAuth, baseClear, eq, isNull } from '@ormod/database'
import type { FastifyInstance } from 'fastify'
import type { BaseEntry } from 'ormod-rcon'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { asUser, call, settle, startApp } from '../helpers/integration.js'
import type { StubRcon } from '../helpers/stub-rcon.js'
import { stubFactory } from '../helpers/stub-rcon.js'

const ALEX = '76561198000000001'
const BO = '76561198000000002'
const CY = '76561198000000003'
const WIPE = Date.UTC(2026, 11, 1)
// ticks are 100 ns since 0001-01-01
const ticks = (ms: number) => {
  return (ms + 62_135_596_800_000) * 10_000
}
const location = { x: 10, y: 2, z: 30 }

describe('bases', () => {
  let app: FastifyInstance
  let owner = ''
  let counter = 0
  const stubs = stubFactory()

  const makeServer = async (
    list: BaseEntry[] = []
  ): Promise<{ id: string; stub: StubRcon }> => {
    counter += 1
    const res = await call(app, owner, 'POST', '/api/servers', {
      name: `Bases ${counter}`,
      host: `bases${counter}.example.com`,
      port: 27_015,
      password: 'rcon-secret',
    })
    const { id, host } = res.json() as { id: string; host: string }
    const stub = stubs.latest(host)!
    stub.handlers.set('getserversettings', () => {
      return { WorldSeed: 'seed', ServerWipeTime: ticks(WIPE) }
    })
    stub.handlers.set('getbases', () => {
      return { bases: list }
    })
    stub.becomeReady()
    await vi.waitFor(() => {
      expect(app.rcon.status(id).state).toBe('online')
    })
    await settle(app, stub)
    return { id, stub }
  }

  const ready = async (stub: StubRcon, list: BaseEntry[]) => {
    stub.handlers.set('getbases', () => {
      return { bases: list }
    })
    stub.becomeReady()
    await settle(app, stub)
  }

  const bases = (serverId: string) => {
    return app.db.select().from(base).where(eq(base.serverId, serverId))
  }

  const auths = async (serverId: string) => {
    const rows = await app.db
      .select({ auth: baseAuth, gameBaseId: base.gameBaseId })
      .from(baseAuth)
      .innerJoin(base, eq(base.id, baseAuth.baseId))
      .where(eq(base.serverId, serverId))
      .orderBy(baseAuth.authorizedAt, baseAuth.steamId)
    return rows.map(({ auth, gameBaseId }) => {
      return { ...auth, gameBaseId }
    })
  }

  const clears = (serverId: string) => {
    return app.db
      .select({ clear: baseClear })
      .from(baseClear)
      .innerJoin(base, eq(base.id, baseClear.baseId))
      .where(eq(base.serverId, serverId))
  }

  const auth = (
    stub: StubRcon,
    steamId: string,
    id: string,
    isOwner = false,
    baseId = 7
  ) => {
    stub.gameEvent(
      {
        name: 'base.auth',
        baseId,
        steamId,
        displayName: 'x',
        location,
        owner: isOwner,
        poi: false,
      },
      id
    )
  }

  const clear = (
    stub: StubRcon,
    id: string,
    reason: 'cleared' | 'destroyed' = 'destroyed'
  ) => {
    stub.gameEvent(
      { name: 'base.clear', baseId: 7, location, reason, poi: false },
      id
    )
  }

  const entry = (baseId: number, authorized: string[]): BaseEntry => {
    return {
      baseId,
      location: { x: 1, y: 2, z: 3 },
      active: true,
      poi: false,
      teamAllowed: true,
      authorized,
    }
  }

  beforeAll(async () => {
    app = (await startApp({}, { createRcon: stubs.createRcon })).app
    owner = await asUser(app, 'owner')
  })

  afterAll(async () => {
    await app?.close()
  })

  it('creates the base and an owner row on base.auth', async () => {
    const { id, stub } = await makeServer()
    auth(stub, ALEX, 'a1', true)
    await vi.waitFor(async () => {
      expect(await auths(id)).toHaveLength(1)
    })
    const [row] = await bases(id)
    expect(row).toMatchObject({
      gameBaseId: 7,
      x: 10,
      poi: false,
      clearedAt: null,
      teamAllowed: null,
    })
    expect(row!.worldId).not.toBeNull()
    expect((await auths(id))[0]).toMatchObject({
      steamId: ALEX,
      owner: true,
      removedAt: null,
      inferred: false,
    })
  })

  it('keeps one row for a replayed event and adds a second player', async () => {
    const { id, stub } = await makeServer()
    auth(stub, ALEX, 'a1', true)
    auth(stub, ALEX, 'a1', true)
    auth(stub, BO, 'a2')
    await settle(app, stub)
    const rows = await auths(id)
    expect(
      rows.map((row) => {
        return [row.steamId, row.owner]
      })
    ).toEqual([
      [ALEX, true],
      [BO, false],
    ])
    expect(await bases(id)).toHaveLength(1)
  })

  it('closes every open row on base.clear and records it once', async () => {
    const { id, stub } = await makeServer()
    auth(stub, ALEX, 'a1', true)
    auth(stub, BO, 'a2')
    clear(stub, 'c1')
    clear(stub, 'c1')
    await settle(app, stub)
    const [row] = await bases(id)
    expect(row).toMatchObject({
      clearedAt: expect.any(Date),
      clearReason: 'destroyed',
    })
    for (const each of await auths(id)) {
      expect(each).toMatchObject({
        removedAt: expect.any(Date),
        removeReason: 'destroyed',
      })
    }
    expect(await clears(id)).toMatchObject([
      { clear: { reason: 'destroyed', eventId: 'c1' } },
    ])
  })

  it('reopens the same base on a new auth after a clear', async () => {
    const { id, stub } = await makeServer()
    auth(stub, ALEX, 'a1', true)
    clear(stub, 'c1', 'cleared')
    auth(stub, BO, 'a2', true)
    await settle(app, stub)
    const [row] = await bases(id)
    expect(await bases(id)).toHaveLength(1)
    expect(row).toMatchObject({ clearedAt: null, clearReason: null })
    const rows = await auths(id)
    expect(rows).toHaveLength(2)
    expect(rows[0]).toMatchObject({ steamId: ALEX, removeReason: 'cleared' })
    expect(rows[1]).toMatchObject({ steamId: BO, removedAt: null })
  })

  it('infers rows on ready and closes what the game dropped', async () => {
    const { id, stub } = await makeServer()
    auth(stub, ALEX, 'a1', true)
    auth(stub, BO, 'a2')
    auth(stub, CY, 'a3', true, 9)
    await settle(app, stub)

    await ready(stub, [{ ...entry(7, [ALEX, CY]), teamAllowed: false }])

    const rows = await auths(id)
    const find = (steamId: string, gameBaseId: number) => {
      return rows.find((row) => {
        return row.steamId === steamId && row.gameBaseId === gameBaseId
      })
    }
    expect(find(BO, 7)).toMatchObject({ removeReason: 'missing' })
    expect(find(CY, 9)).toMatchObject({ removeReason: 'missing' })
    expect(find(ALEX, 7)).toMatchObject({ removedAt: null })
    expect(find(CY, 7)).toMatchObject({
      removedAt: null,
      inferred: true,
      owner: false,
    })
    const found = (await bases(id)).find((row) => {
      return row.gameBaseId === 7
    })
    expect(found).toMatchObject({
      teamAllowed: false,
      active: true,
      x: 1,
      z: 3,
    })
    expect(await clears(id)).toHaveLength(0)
  })

  it('opens an inferred owner row for a base the panel never saw', async () => {
    const { id } = await makeServer([entry(4, [BO, ALEX])])
    const rows = await auths(id)
    expect(rows).toHaveLength(2)
    expect(
      rows.find((row) => {
        return row.steamId === BO
      })
    ).toMatchObject({ owner: true, inferred: true })
    expect(
      rows.find((row) => {
        return row.steamId === ALEX
      })
    ).toMatchObject({ owner: false, inferred: true })
  })

  it('changes nothing while the settings read fails', async () => {
    const { id, stub } = await makeServer()
    auth(stub, ALEX, 'a1', true)
    await settle(app, stub)
    stub.handlers.set('getserversettings', () => {
      throw new Error('boom')
    })
    await ready(stub, [])
    const open = await app.db
      .select()
      .from(baseAuth)
      .innerJoin(base, eq(base.id, baseAuth.baseId))
      .where(and(eq(base.serverId, id), isNull(baseAuth.removedAt)))
    expect(open).toHaveLength(1)
  })
})
