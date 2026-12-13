import type { ListServersQuery } from '@ormod/api/schemas/servers'
import { describe, expect, expectTypeOf, it } from 'vitest'
import { z } from 'zod'
import { listSearch } from '@/lib/list-search'

const { validateSearch, defaults } = listSearch({
  sort: ['name', 'port'],
  defaultSort: 'name',
  filters: { secure: z.boolean().optional().catch(undefined) },
})

describe('listSearch', () => {
  it('applies the defaults to an empty search', () => {
    expect(validateSearch.parse({})).toEqual({
      sort: 'name',
      order: 'asc',
      q: '',
    })
  })

  it('keeps valid values', () => {
    expect(
      validateSearch.parse({
        sort: 'port',
        order: 'desc',
        q: 'x',
        secure: true,
      })
    ).toEqual({ sort: 'port', order: 'desc', q: 'x', secure: true })
  })

  it('falls back to the default for a bad sort or order', () => {
    const parsed = validateSearch.parse({ sort: 'bogus', order: 'sideways' })
    expect(parsed.sort).toBe('name')
    expect(parsed.order).toBe('asc')
  })

  it('turns a numeric q into a string', () => {
    expect(validateSearch.parse({ q: 123 }).q).toBe('123')
  })

  it('drops a bad filter value', () => {
    expect(validateSearch.parse({ secure: 'maybe' }).secure).toBeUndefined()
  })

  it('outputs a query the api list accepts', () => {
    expectTypeOf<z.output<typeof validateSearch>>().toExtend<
      Pick<ListServersQuery, 'sort' | 'order' | 'q'>
    >()
  })

  it('exposes defaults that match the parsed empty search', () => {
    expect(defaults).toEqual(validateSearch.parse({}))
  })
})
