import { z } from 'zod'

interface ListQueryOptions<S extends string, F extends z.ZodRawShape> {
  // only NOT NULL columns, a NULL breaks the keyset comparison
  sort: readonly [S, ...S[]]
  defaultSort: NoInfer<S>
  filters: F
}

// q is the free-text search on every list, each resource decides what it
// matches
export const listQuery = <const S extends string, F extends z.ZodRawShape>({
  sort,
  defaultSort,
  filters,
}: ListQueryOptions<S, F>) => {
  return z.object({
    limit: z.coerce.number().int().min(1).max(100).default(50),
    cursor: z.string().max(1024).optional(),
    sort: z.enum(sort).default(defaultSort),
    order: z.enum(['asc', 'desc']).default('asc'),
    q: z
      .string()
      .trim()
      .max(100)
      // postgres rejects a NUL in text
      .refine((value) => {
        return !value.includes('\0')
      })
      .optional(),
    ...filters,
  })
}

export const Page = <T extends z.ZodType>(item: T) => {
  return z.object({
    items: z.array(item),
    nextCursor: z.string().nullable(),
  })
}
