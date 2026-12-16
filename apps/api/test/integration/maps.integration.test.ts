import { gunzipSync, gzipSync } from 'node:zlib'
import { auditLog, eq, organization, worldMap } from '@ormod/database'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { asMember, asUser, call, startApp } from '../helpers/integration.js'

const makeMap = (seed: string, overrides: Record<string, unknown> = {}) => {
  return {
    format: 1,
    seed,
    gameVersion: '0.1.2',
    limit: 150,
    water: 0,
    half: 150,
    step: 100,
    cols: 3,
    heights: Buffer.alloc(18).toString('base64'),
    ground: {
      step: 100,
      cols: 3,
      colors: Array(8).fill('#465233'),
      cells: Buffer.alloc(9).toString('base64'),
      trees: Buffer.alloc(9).toString('base64'),
    },
    towns: [{ name: 'Harbor', x: 10, z: 20, size: 5 }],
    roads: [
      {
        type: 'rural',
        points: [
          [0, 0],
          [50, 50],
        ],
      },
    ],
    plots: [
      {
        name: 'Plot',
        safe: true,
        x: 1,
        z: 2,
        outline: [
          [0, 0],
          [1, 0],
          [1, 1],
        ],
        buildings: [[0, 0, 1, 0, 1, 1, 0, 1]],
      },
    ],
    ...overrides,
  }
}

const gzipJson = (value: unknown) => {
  return gzipSync(JSON.stringify(value))
}

describe('/api/maps', () => {
  let app: FastifyInstance
  let owner = ''
  let nobody = ''
  let organizationId = ''

  const put = (cookie: string, payload: Buffer, type = 'application/gzip') => {
    return app.inject({
      method: 'PUT',
      url: '/api/maps',
      headers: { cookie, 'content-type': type },
      payload,
    })
  }

  beforeAll(async () => {
    app = (await startApp()).app
    owner = await asUser(app, 'owner', 'Olive Owner')
    nobody = await asMember(app, 'nobody')
    const [org] = await app.db.select().from(organization)
    organizationId = org!.id
  })

  afterAll(async () => {
    await app?.close()
  })

  it('uploads, lists and serves the same file, unpacked once', async () => {
    const original = makeMap('seed-one')
    const up = await put(owner, gzipJson(original))
    expect(up.statusCode).toBe(200)
    expect(up.json()).toMatchObject({
      seed: 'seed-one',
      gameVersion: '0.1.2',
      size: gzipJson(original).length,
    })

    const list = await call(app, owner, 'GET', '/api/maps')
    expect(list.json().items).toHaveLength(1)
    expect(list.json().items[0]).toMatchObject({ seed: 'seed-one' })

    const file = await app.inject({
      method: 'GET',
      url: '/api/maps/seed-one/file',
      headers: { cookie: owner, 'accept-encoding': 'gzip' },
    })
    expect(file.statusCode).toBe(200)
    expect(file.headers['content-encoding']).toBe('gzip')
    expect(file.headers['content-type']).toBe('application/json; charset=utf-8')
    expect(file.headers['cache-control']).toBe('private, no-cache')
    expect(JSON.parse(gunzipSync(file.rawPayload).toString())).toEqual(original)

    const again = await app.inject({
      method: 'GET',
      url: '/api/maps/seed-one/file',
      headers: {
        cookie: owner,
        'accept-encoding': 'gzip',
        'if-none-match': file.headers.etag as string,
      },
    })
    expect(again.statusCode).toBe(304)
  })

  it('replaces a map with the same seed', async () => {
    await put(owner, gzipJson(makeMap('seed-two')))
    const second = await put(
      owner,
      gzipJson(makeMap('seed-two', { gameVersion: '0.2.0' }))
    )
    expect(second.statusCode).toBe(200)
    const items = (await call(app, owner, 'GET', '/api/maps')).json().items
    const same = items.filter((item: { seed: string }) => {
      return item.seed === 'seed-two'
    })
    expect(same).toHaveLength(1)
    expect(same[0].gameVersion).toBe('0.2.0')
  })

  it('rejects a file it cannot read', async () => {
    const good = makeMap('seed-bad')
    const bad: [string, Buffer][] = [
      ['not gzip', Buffer.from('hello')],
      ['gzip of text', gzipSync('not json')],
      [
        'wrong heights length',
        gzipJson(
          makeMap('seed-bad', { heights: Buffer.alloc(4).toString('base64') })
        ),
      ],
      [
        'wrong ground length',
        gzipJson({
          ...good,
          ground: { ...good.ground, trees: Buffer.alloc(2).toString('base64') },
        }),
      ],
      ['unpacks too large', gzipSync(Buffer.alloc(65 * 1024 * 1024))],
    ]
    for (const [label, payload] of bad) {
      const res = await put(owner, payload)
      expect(res.statusCode, label).toBe(400)
      expect(res.json().code, label).toBe('MAP_FILE_INVALID')
    }
    const items = (await call(app, owner, 'GET', '/api/maps')).json().items
    expect(
      items.some((item: { seed: string }) => {
        return item.seed === 'seed-bad'
      })
    ).toBe(false)
  })

  it('keeps one community from seeing another one', async () => {
    const other = 'other-org'
    await app.db.insert(organization).values({
      id: other,
      name: 'Other',
      slug: 'other',
      createdAt: new Date(),
    })
    await app.db.insert(worldMap).values({
      organizationId: other,
      seed: 'seed-theirs',
      gameVersion: '1',
      data: gzipJson(makeMap('seed-theirs')),
      uploadedAt: new Date(),
    })
    const items = (await call(app, owner, 'GET', '/api/maps')).json().items
    expect(
      items.some((item: { seed: string }) => {
        return item.seed === 'seed-theirs'
      })
    ).toBe(false)
    const file = await call(app, owner, 'GET', '/api/maps/seed-theirs/file')
    expect(file.statusCode).toBe(404)
    expect(file.json().code).toBe('MAP_NOT_FOUND')
    const del = await call(app, owner, 'DELETE', '/api/maps/seed-theirs')
    expect(del.statusCode).toBe(404)
  })

  it('refuses a member without server access', async () => {
    expect((await call(app, nobody, 'GET', '/api/maps')).statusCode).toBe(403)
    expect(
      (await call(app, nobody, 'GET', '/api/maps/seed-one/file')).statusCode
    ).toBe(403)
    expect((await put(nobody, gzipJson(makeMap('s')))).statusCode).toBe(403)
  })

  it('deletes a map', async () => {
    await put(owner, gzipJson(makeMap('seed-gone')))
    const del = await call(app, owner, 'DELETE', '/api/maps/seed-gone')
    expect(del.statusCode).toBe(204)
    const again = await call(app, owner, 'DELETE', '/api/maps/seed-gone')
    expect(again.statusCode).toBe(404)
    expect(
      (await call(app, owner, 'GET', '/api/maps/seed-gone/file')).statusCode
    ).toBe(404)
  })

  it('audits an upload with the seed and no details', async () => {
    await put(owner, gzipJson(makeMap('seed-audit')))
    const row = await vi.waitFor(async () => {
      const [found] = await app.db
        .select()
        .from(auditLog)
        .where(eq(auditLog.target, 'seed-audit'))
      expect(found).toBeDefined()
      return found!
    })
    expect(row).toMatchObject({
      action: 'map.upload',
      organizationId,
      details: {},
    })
  })
})
