import { describe, expect, it } from 'vitest'
import { decodeCursor, encodeCursor } from '../../src/lib/paginate.js'

const raw = (value: unknown): string => {
  return Buffer.from(JSON.stringify(value)).toString('base64url')
}

describe('encodeCursor and decodeCursor', () => {
  const cursor = {
    sort: 'name',
    order: 'asc',
    value: 'alpha',
    id: 'a1',
  } as const

  it('round trips', () => {
    expect(decodeCursor(encodeCursor(cursor), 'name', 'asc')).toEqual(cursor)
  })

  it('rejects a cursor made for another sort', () => {
    expect(() => {
      return decodeCursor(encodeCursor(cursor), 'host', 'asc')
    }).toThrow(expect.objectContaining({ code: 'INVALID_CURSOR' }))
  })

  it('rejects a cursor made for another order', () => {
    expect(() => {
      return decodeCursor(encodeCursor(cursor), 'name', 'desc')
    }).toThrow(expect.objectContaining({ code: 'INVALID_CURSOR' }))
  })

  it.each([
    ['garbage base64', '!!!not base64!!!'],
    ['base64 of non-JSON', Buffer.from('not json').toString('base64url')],
    ['JSON of the wrong shape', raw({ sort: 'name' })],
    ['a non-object', raw([1, 2])],
    ['a bad order', raw({ ...cursor, order: 'up' })],
    ['a boolean value', raw({ ...cursor, value: true })],
  ])('rejects %s', (_label, value) => {
    expect(() => {
      return decodeCursor(value, 'name', 'asc')
    }).toThrow(expect.objectContaining({ code: 'INVALID_CURSOR' }))
  })
})
