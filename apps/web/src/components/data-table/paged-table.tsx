import type {
  InfiniteData,
  UseInfiniteQueryResult,
} from '@tanstack/react-query'
import type { JSX, ReactNode } from 'react'
import { Button } from '@/components/ui/button'
import { TABLE, TH } from '@/components/ui/table'
import { errorMessage } from '@/lib/errors'
import { cn } from '@/lib/utils'
import { m } from '@/paraglide/messages.js'

export interface PagedColumn<T> {
  id: string
  header: string
  cell: (row: T) => ReactNode
  // reaches the header and the cells: NUM, DROP, a width
  className?: string
}

interface Props<T extends { id: string }> {
  label: string
  columns: PagedColumn<T>[]
  query: UseInfiniteQueryResult<InfiniteData<{ items: T[] }>>
  emptyMessage: string
}

// Rows in the page's own flow with a Load more button, for lists a person
// reads top-down. Cells wrap, so a chat message keeps its full text.
export const PagedTable = <T extends { id: string }>({
  label,
  columns,
  query,
  emptyMessage,
}: Props<T>): JSX.Element => {
  const rows =
    query.data?.pages.flatMap((page) => {
      return page.items
    }) ?? []

  if (query.status === 'pending') {
    return <p className="py-3 text-sm text-muted">{m.common_loading()}</p>
  }
  if (query.status === 'error') {
    return (
      <div className="flex items-center gap-3 py-3 text-sm text-muted">
        <span role="alert">{errorMessage(query.error)}</span>
        <Button
          variant="ghost"
          size="sm"
          onClick={() => {
            void query.refetch()
          }}
        >
          {m.common_retry()}
        </Button>
      </div>
    )
  }
  if (rows.length === 0) {
    return <p className="py-3 text-sm text-muted">{emptyMessage}</p>
  }

  return (
    <>
      <table aria-label={label} className={TABLE}>
        <thead>
          <tr>
            {columns.map((column) => {
              return (
                <th
                  key={column.id}
                  scope="col"
                  className={cn(TH, column.className)}
                >
                  {column.header}
                </th>
              )
            })}
          </tr>
        </thead>
        <tbody>
          {rows.map((row) => {
            return (
              <tr
                key={row.id}
                className="min-h-[41px] border-b border-line align-top transition-colors duration-150 hover:bg-fg/3"
              >
                {columns.map((column) => {
                  return (
                    <td
                      key={column.id}
                      className={cn(
                        'px-3 py-2.5 first:pl-0 last:pr-0',
                        column.className
                      )}
                    >
                      {column.cell(row)}
                    </td>
                  )
                })}
              </tr>
            )
          })}
        </tbody>
      </table>
      {query.hasNextPage && (
        <div className="flex justify-center py-4">
          <Button
            variant="ghost"
            size="sm"
            disabled={query.isFetchingNextPage}
            onClick={() => {
              void query.fetchNextPage()
            }}
          >
            {query.isFetchingNextPage
              ? m.table_loading_more()
              : m.table_load_more()}
          </Button>
        </div>
      )}
    </>
  )
}
