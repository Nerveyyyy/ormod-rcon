import { IconArrowDown, IconArrowUp } from '@tabler/icons-react'
import type {
  InfiniteData,
  UseInfiniteQueryResult,
} from '@tanstack/react-query'
import type { ColumnDef, SortingState, Updater } from '@tanstack/react-table'
import {
  columnSizingFeature,
  rowSortingFeature,
  tableFeatures,
  useTable,
} from '@tanstack/react-table'
import { useVirtualizer } from '@tanstack/react-virtual'
import type { JSX, ReactNode } from 'react'
import { useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react'
import { Button } from '@/components/ui/button'
import { TABLE, TH } from '@/components/ui/table'
import { errorMessage } from '@/lib/errors'
import { cn } from '@/lib/utils'
import { m } from '@/paraglide/messages.js'

export const listFeatures = tableFeatures({
  rowSortingFeature,
  columnSizingFeature,
})

export interface ListSort<S extends string = string> {
  sort: S
  order: 'asc' | 'desc'
}

interface Props<TData extends { id: string }, S extends string> {
  label: string
  columns: ColumnDef<typeof listFeatures, TData>[]
  query: UseInfiniteQueryResult<InfiniteData<{ items: TData[] }>>
  sort: ListSort<S>
  onSortChange: (sort: ListSort<S>) => void
  // scrolls back to the top when it changes, pass the sort and filters
  resetKey: string
  emptyMessage: string
  onRowClick?: (row: TData) => void
  // shown above the table while rows are selected
  bulkBar?: ReactNode
  className?: string
}

// a column's `meta.className` reaches its header and cells, for right-aligned
// numbers (NUM) or a column a phone drops (DROP)
const columnClass = (meta: unknown): string | undefined => {
  return (meta as { className?: string } | undefined)?.className
}

const ROW_HEIGHT = 41

const ARIA_SORT = { asc: 'ascending', desc: 'descending' } as const

// Virtual rows sit between two spacer rows, so the table keeps its native
// layout and semantics.
export const DataTable = <TData extends { id: string }, S extends string>({
  label,
  columns,
  query,
  sort,
  onSortChange,
  resetKey,
  emptyMessage,
  onRowClick,
  bulkBar,
  className,
}: Props<TData, S>): JSX.Element => {
  const scrollRef = useRef<HTMLDivElement>(null)
  const {
    data,
    error,
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
    fetchNextPage,
  } = query
  const items = useMemo(() => {
    return (
      data?.pages.flatMap((page) => {
        return page.items
      }) ?? []
    )
  }, [data])

  const sorting: SortingState = [{ id: sort.sort, desc: sort.order === 'desc' }]
  const table = useTable({
    features: listFeatures,
    columns,
    data: items,
    getRowId: (row) => {
      return row.id
    },
    manualSorting: true,
    enableMultiSort: false,
    enableSortingRemoval: false,
    sortDescFirst: false,
    state: { sorting },
    onSortingChange: (updater: Updater<SortingState>) => {
      const [next] = typeof updater === 'function' ? updater(sorting) : updater
      if (next) {
        // a sortable column's id is its sort field
        onSortChange({ sort: next.id as S, order: next.desc ? 'desc' : 'asc' })
      }
    },
  })
  const rows = table.getRowModel().rows

  const virtualizer = useVirtualizer({
    count: hasNextPage ? rows.length + 1 : rows.length,
    getScrollElement: () => {
      return scrollRef.current
    },
    estimateSize: () => {
      return ROW_HEIGHT
    },
    overscan: 10,
  })
  const virtualItems = virtualizer.getVirtualItems()

  useEffect(() => {
    const last = virtualItems.at(-1)
    if (
      last &&
      last.index >= rows.length - 1 &&
      hasNextPage &&
      !isFetchingNextPage &&
      !isFetchNextPageError
    ) {
      void fetchNextPage()
    }
  }, [
    virtualItems,
    rows.length,
    hasNextPage,
    isFetchingNextPage,
    isFetchNextPageError,
    fetchNextPage,
  ])

  // biome-ignore lint/correctness/useExhaustiveDependencies: resetKey is the trigger, a new sort or filter starts at the top
  useEffect(() => {
    virtualizer.scrollToIndex(0)
  }, [resetKey, virtualizer])

  // columns a phone hides still count in colSpan and would add empty ones
  const tableRef = useRef<HTMLTableElement>(null)
  const leafCount = table.getAllLeafColumns().length
  const [columnCount, setColumnCount] = useState(leafCount)
  useLayoutEffect(() => {
    const element = tableRef.current
    if (!element) return
    const count = (): void => {
      const shown = [...element.querySelectorAll('thead th')].filter((th) => {
        return (th as HTMLElement).offsetWidth > 0
      }).length
      setColumnCount(shown || leafCount)
    }
    count()
    const observer = new ResizeObserver(count)
    observer.observe(element)
    return () => {
      observer.disconnect()
    }
  }, [leafCount])
  const fullRow = (content: ReactNode, key?: string): JSX.Element => {
    return (
      <tr key={key}>
        <td colSpan={columnCount} className="py-3 text-sm text-muted">
          <div className="flex items-center gap-3">{content}</div>
        </td>
      </tr>
    )
  }
  const retry = (onRetry: () => void): JSX.Element => {
    return (
      <>
        <span role="alert">{errorMessage(error)}</span>
        <Button variant="ghost" size="sm" onClick={onRetry}>
          {m.common_retry()}
        </Button>
      </>
    )
  }

  let body: ReactNode
  if (query.status === 'pending') {
    body = fullRow(m.common_loading())
  } else if (query.status === 'error') {
    body = fullRow(
      retry(() => {
        void query.refetch()
      })
    )
  } else if (rows.length === 0) {
    body = fullRow(emptyMessage)
  } else {
    const first = virtualItems[0]
    const last = virtualItems.at(-1)
    const before = first ? first.start : 0
    const after = last ? virtualizer.getTotalSize() - last.end : 0
    body = (
      <>
        {before > 0 && (
          <tr>
            <td colSpan={columnCount} style={{ height: before }} />
          </tr>
        )}
        {virtualItems.map((item) => {
          const row = rows[item.index]
          if (!row) {
            return fullRow(
              isFetchNextPageError
                ? retry(() => {
                    void fetchNextPage()
                  })
                : m.table_loading_more(),
              'loader'
            )
          }
          return (
            <tr
              key={row.id}
              tabIndex={onRowClick ? 0 : undefined}
              onClick={
                onRowClick
                  ? () => {
                      onRowClick(row.original)
                    }
                  : undefined
              }
              onKeyDown={
                onRowClick
                  ? (event) => {
                      if (event.key === 'Enter') onRowClick(row.original)
                    }
                  : undefined
              }
              className={cn(
                'border-b border-line transition-colors duration-150 hover:bg-fg/3',
                onRowClick &&
                  'cursor-pointer focus-visible:bg-fg/5 focus-visible:outline-none'
              )}
              style={{ height: item.size }}
            >
              {row.getAllCells().map((cell) => {
                return (
                  <td
                    key={cell.id}
                    className={cn(
                      'truncate px-3 first:pl-0 last:pr-0',
                      columnClass(cell.column.columnDef.meta)
                    )}
                  >
                    <table.FlexRender cell={cell} />
                  </td>
                )
              })}
            </tr>
          )
        })}
        {after > 0 && (
          <tr>
            <td colSpan={columnCount} style={{ height: after }} />
          </tr>
        )}
      </>
    )
  }

  return (
    <div ref={scrollRef} className={cn('overflow-auto', className)}>
      {bulkBar}
      <table
        ref={tableRef}
        aria-label={label}
        className={cn(TABLE, 'table-fixed')}
      >
        <thead className="sticky top-0 z-10 bg-ground">
          {table.getHeaderGroups().map((group) => {
            return (
              <tr key={group.id}>
                {group.headers.map((header) => {
                  const sorted = header.column.getIsSorted()
                  return (
                    <th
                      key={header.id}
                      scope="col"
                      aria-sort={sorted ? ARIA_SORT[sorted] : undefined}
                      className={cn(
                        TH,
                        columnClass(header.column.columnDef.meta)
                      )}
                      style={{
                        width: `${(header.getSize() / table.getTotalSize()) * 100}%`,
                      }}
                    >
                      {header.column.getCanSort() ? (
                        <button
                          type="button"
                          onClick={header.column.getToggleSortingHandler()}
                          className="inline-flex items-center gap-1 rounded-sm hover:text-fg focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-accent"
                        >
                          <table.FlexRender header={header} />
                          {sorted === 'asc' && (
                            <IconArrowUp size={14} aria-hidden="true" />
                          )}
                          {sorted === 'desc' && (
                            <IconArrowDown size={14} aria-hidden="true" />
                          )}
                        </button>
                      ) : (
                        <table.FlexRender header={header} />
                      )}
                    </th>
                  )
                })}
              </tr>
            )
          })}
        </thead>
        <tbody>{body}</tbody>
      </table>
    </div>
  )
}
