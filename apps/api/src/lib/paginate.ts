import type { PgColumn, SQL } from '@ormod/database'
import { and, asc, desc, eq, gt, lt, or } from '@ormod/database'
import { z } from 'zod'
import { InvalidCursor } from './errors.js'

type SortOrder = 'asc' | 'desc'

interface Cursor {
  sort: string
  order: SortOrder
  value: string | number
  id: string
}

// postgres rejects a NUL in text, so a forged one would be a 500
const pgText = z.string().refine((value) => {
  return !value.includes('\0')
})

const CursorShape = z.object({
  sort: z.string(),
  order: z.enum(['asc', 'desc']),
  value: z.union([z.string(), z.number()]),
  id: pgText,
})

// what each sortable column type reads back from a cursor; dates travel as
// ISO strings
const CURSOR_VALUES: Record<string, z.ZodType<unknown>> = {
  string: pgText,
  // shortcut: number columns are assumed integer, widen when a bigint or real
  // column becomes sortable
  number: z.int32(),
  // postgres has no year 0
  date: z.iso
    .datetime()
    .refine((value) => {
      return !value.startsWith('0000')
    })
    .transform((value) => {
      return new Date(value)
    }),
}

export const encodeCursor = (cursor: Cursor): string => {
  return Buffer.from(JSON.stringify(cursor)).toString('base64url')
}

// a cursor only continues the sort it was made for
export const decodeCursor = (
  raw: string,
  sort: string,
  order: SortOrder
): Cursor => {
  let cursor: Cursor
  try {
    cursor = CursorShape.parse(
      JSON.parse(Buffer.from(raw, 'base64url').toString('utf8'))
    )
  } catch {
    throw new InvalidCursor()
  }
  if (cursor.sort !== sort || cursor.order !== order) {
    throw new InvalidCursor()
  }
  return cursor
}

export interface ListParams<S extends string> {
  limit: number
  cursor?: string
  sort: S
  order: SortOrder
}

interface PaginateOptions<S extends string> {
  sortColumns: Record<S, PgColumn>
  idColumn: PgColumn
  // the resource's own filters, the cursor condition is added to them
  where?: SQL
}

interface PageClauses {
  where: SQL | undefined
  orderBy: SQL[]
  limit: number
}

type Row<S extends string> = Record<S, unknown> & { id: string }

// Keyset pagination over (sort column, id), with id breaking ties. `run` does
// the select with the clauses it is given and returns the sort fields and id
// under the same names.
export const paginate = async <S extends string, R extends Row<S>>(
  query: ListParams<S>,
  { sortColumns, idColumn, where }: PaginateOptions<S>,
  run: (clauses: PageClauses) => PromiseLike<R[]>
): Promise<{ items: R[]; nextCursor: string | null }> => {
  const { limit, sort, order } = query
  const column = sortColumns[sort]
  const direction = order === 'asc' ? asc : desc
  const after = order === 'asc' ? gt : lt

  let afterCursor: SQL | undefined
  if (query.cursor) {
    const cursor = decodeCursor(query.cursor, sort, order)
    const value = CURSOR_VALUES[column.dataType]?.safeParse(cursor.value)
    if (!value?.success) throw new InvalidCursor()
    afterCursor = or(
      after(column, value.data),
      and(eq(column, value.data), after(idColumn, cursor.id))
    )
  }

  const rows = await run({
    where: and(where, afterCursor),
    orderBy: [direction(column), direction(idColumn)],
    limit: limit + 1,
  })
  const items = rows.slice(0, limit)
  const last = items.at(-1)
  if (rows.length <= limit || !last) return { items, nextCursor: null }

  const value = last[sort]
  return {
    items,
    nextCursor: encodeCursor({
      sort,
      order,
      value:
        value instanceof Date
          ? value.toISOString()
          : (value as string | number),
      id: last.id,
    }),
  }
}

export const escapeLike = (value: string): string => {
  return value.replaceAll(/[\\%_]/g, '\\$&')
}
