import { z } from 'zod'

interface ListSearchOptions<S extends string, F extends z.ZodRawShape> {
  sort: readonly [S, ...S[]]
  defaultSort: NoInfer<S>
  filters: F
}

// A list's sort, order and filters live in the URL, so a view can be shared
// and the back button works. A bad value falls back to its default rather
// than failing the route. Pass `defaults` to stripSearchParams on the route
// to keep them out of the URL, and navigate list changes with
// `resetScroll: false`: the router would otherwise put the table's old scroll
// position back after DataTable returns it to the top.
export const listSearch = <const S extends string, F extends z.ZodRawShape>({
  sort,
  defaultSort,
  filters,
}: ListSearchOptions<S, F>) => {
  const validateSearch = z.object({
    sort: z.enum(sort).default(defaultSort).catch(defaultSort),
    order: z.enum(['asc', 'desc']).default('asc').catch('asc'),
    // the router reads ?q=123 as a number
    q: z.coerce.string().default('').catch(''),
    ...filters,
  })
  return {
    validateSearch,
    defaults: { sort: defaultSort, order: 'asc' as const, q: '' },
  }
}
