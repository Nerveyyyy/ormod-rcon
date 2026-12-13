import { randomUUIDv7 } from 'node:crypto'
import { and, asc, desc, eq, organization, server } from '@ormod/database'
import type { FastifyInstance } from 'fastify'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { encodeCursor, paginate } from '../../src/lib/paginate.js'
import { startApp } from '../helpers/integration.js'

const SORTS = ['name', 'host', 'port', 'createdAt'] as const
type Sort = (typeof SORTS)[number]

const sortColumns = {
  name: server.name,
  host: server.host,
  port: server.port,
  createdAt: server.createdAt,
}

describe('list pagination on postgres', () => {
  let app: FastifyInstance
  const orgId = 'seed'
  const otherOrgId = 'other'

  const page = (
    sort: Sort,
    order: 'asc' | 'desc',
    limit: number,
    cursor?: string
  ) => {
    return paginate(
      { sort, order, limit, cursor },
      {
        sortColumns,
        idColumn: server.id,
        where: eq(server.organizationId, orgId),
      },
      ({ where, orderBy, limit: max }) => {
        return app.db
          .select({
            id: server.id,
            name: server.name,
            host: server.host,
            port: server.port,
            createdAt: server.createdAt,
          })
          .from(server)
          .where(where)
          .orderBy(...orderBy)
          .limit(max)
      }
    )
  }

  const walk = async (sort: Sort, order: 'asc' | 'desc', limit: number) => {
    const ids: string[] = []
    let cursor: string | undefined
    for (let guard = 0; guard < 100; guard += 1) {
      const result = await page(sort, order, limit, cursor)
      ids.push(
        ...result.items.map((item) => {
          return item.id
        })
      )
      if (!result.nextCursor) return ids
      cursor = result.nextCursor
    }
    throw new Error('cursor never ended')
  }

  const reference = async (sort: Sort, order: 'asc' | 'desc') => {
    const direction = order === 'asc' ? asc : desc
    const rows = await app.db
      .select({ id: server.id })
      .from(server)
      .where(eq(server.organizationId, orgId))
      .orderBy(direction(sortColumns[sort]), direction(server.id))
    return rows.map((row) => {
      return row.id
    })
  }

  beforeAll(async () => {
    app = (await startApp()).app
    await app.db
      .insert(organization)
      .values({
        id: orgId,
        name: 'Seed',
        slug: 'seed-test',
        createdAt: new Date(),
      })
      .onConflictDoNothing()
    await app.db.insert(organization).values({
      id: otherOrgId,
      name: 'Other',
      slug: 'other-test',
      createdAt: new Date(),
    })
    // separate statements so the database clock gives each row its own
    // createdAt, with names and ports repeating across pages
    for (let index = 0; index < 11; index += 1) {
      await app.db.insert(server).values({
        id: randomUUIDv7(),
        organizationId: orgId,
        name: `name-${index % 4}`,
        host: `host-${index % 5}.example`,
        port: 27_000 + (index % 3) * 100,
        password: 'x',
      })
    }
    await app.db.insert(server).values({
      id: randomUUIDv7(),
      organizationId: otherOrgId,
      name: 'name-0',
      host: 'host-0.example',
      port: 27_000,
      password: 'x',
    })
  })

  afterAll(async () => {
    await app.close()
  })

  for (const sort of SORTS) {
    for (const order of ['asc', 'desc'] as const) {
      for (const limit of [2, 3]) {
        it(`walks ${sort} ${order} with limit ${limit} like one query`, async () => {
          const ids = await walk(sort, order, limit)
          expect(new Set(ids).size).toBe(ids.length)
          expect(ids).toEqual(await reference(sort, order))
          expect(ids).toHaveLength(11)
        })
      }
    }
  }

  it('gives each row its own millisecond createdAt from the database', async () => {
    const rows = await app.db
      .select({ createdAt: server.createdAt })
      .from(server)
      .where(and(eq(server.organizationId, orgId)))
    expect(
      new Set(
        rows.map((row) => {
          return row.createdAt.getTime()
        })
      ).size
    ).toBeGreaterThan(1)
  })

  it('ends with a null cursor on the last page', async () => {
    const result = await page('name', 'asc', 50)
    expect(result.items).toHaveLength(11)
    expect(result.nextCursor).toBeNull()
  })

  const forged = [
    ['a string for port', 'port', 'abc'],
    ['a float for port', 'port', 1.5],
    ['garbage for createdAt', 'createdAt', 'not a date'],
    ['a number for createdAt', 'createdAt', 5],
    ['a number for name', 'name', 42],
    ['an out of range port', 'port', 2 ** 40],
    ['a NUL for name', 'name', 'a\0b'],
    ['year 0000 for createdAt', 'createdAt', '0000-01-01T00:00:00Z'],
  ] as const

  for (const [label, sort, value] of forged) {
    it(`rejects a forged cursor with ${label}`, async () => {
      const cursor = encodeCursor({ sort, order: 'asc', value, id: 'x' })
      await expect(page(sort, 'asc', 2, cursor)).rejects.toMatchObject({
        code: 'INVALID_CURSOR',
      })
    })
  }
})
