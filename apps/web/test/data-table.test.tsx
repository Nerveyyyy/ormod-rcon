import type {
  InfiniteData,
  UseInfiniteQueryResult,
} from '@tanstack/react-query'
import { createColumnHelper } from '@tanstack/react-table'
import { cleanup, fireEvent, render, screen } from '@testing-library/react'
import { afterEach, beforeAll, describe, expect, it, vi } from 'vitest'
import type { listFeatures } from '@/components/data-table/data-table'
import { DataTable } from '@/components/data-table/data-table'
import { ApiError } from '@/lib/api'

interface Row {
  id: string
  name: string
  host: string
}

const columnHelper = createColumnHelper<typeof listFeatures, Row>()
const columns = columnHelper.columns([
  columnHelper.accessor('name', {
    header: () => {
      return 'Name'
    },
  }),
  columnHelper.accessor('host', {
    header: () => {
      return 'Host'
    },
  }),
  columnHelper.accessor('id', {
    header: () => {
      return 'Id'
    },
    enableSorting: false,
  }),
])

const ROWS: Row[] = [
  { id: 'a', name: 'Alpha', host: 'a.example.com' },
  { id: 'b', name: 'Bravo', host: 'b.example.com' },
]

type Query = UseInfiniteQueryResult<InfiniteData<{ items: Row[] }>>

const makeQuery = (overrides: Record<string, unknown> = {}): Query => {
  return {
    status: 'success',
    data: { pages: [{ items: ROWS }], pageParams: [''] },
    error: null,
    hasNextPage: false,
    isFetchingNextPage: false,
    isFetchNextPageError: false,
    fetchNextPage: vi.fn(),
    refetch: vi.fn(),
    ...overrides,
  } as unknown as Query
}

const renderTable = (query: Query, extra: Record<string, unknown> = {}) => {
  const onSortChange = vi.fn()
  render(
    <DataTable
      label="Servers"
      columns={columns}
      query={query}
      sort={{ sort: 'name', order: 'asc' }}
      onSortChange={onSortChange}
      resetKey="k"
      emptyMessage="Nothing here."
      {...extra}
    />
  )
  return onSortChange
}

describe('DataTable', () => {
  // jsdom has no layout, so the virtualizer sees a zero-height scroller
  beforeAll(() => {
    vi.stubGlobal(
      'ResizeObserver',
      class {
        observe(): void {}
        unobserve(): void {}
        disconnect(): void {}
      }
    )
    Object.defineProperty(HTMLElement.prototype, 'clientHeight', {
      configurable: true,
      value: 600,
    })
    Object.defineProperty(HTMLElement.prototype, 'clientWidth', {
      configurable: true,
      value: 800,
    })
  })

  afterEach(() => {
    cleanup()
  })

  it('renders the rows of every loaded page', () => {
    const query = makeQuery({
      data: {
        pages: [{ items: [ROWS[0]] }, { items: [ROWS[1]] }],
        pageParams: ['', 'next'],
      },
    })
    renderTable(query)
    expect(screen.getByText('Alpha')).toBeDefined()
    expect(screen.getByText('Bravo')).toBeDefined()
    expect(screen.getByText('b.example.com')).toBeDefined()
  })

  it('shows the empty message when there are no rows', () => {
    renderTable(
      makeQuery({ data: { pages: [{ items: [] }], pageParams: [''] } })
    )
    expect(screen.getByText('Nothing here.')).toBeDefined()
  })

  it('shows the loading state while the first page loads', () => {
    renderTable(makeQuery({ status: 'pending', data: undefined }))
    expect(screen.getByText('Loading...')).toBeDefined()
  })

  it('shows the error with a retry button that refetches', () => {
    const refetch = vi.fn()
    renderTable(
      makeQuery({
        status: 'error',
        data: undefined,
        error: new ApiError(400, 'raw', 'INVALID_CURSOR'),
        refetch,
      })
    )
    expect(screen.getByRole('alert').textContent).toMatch(/list changed/i)
    fireEvent.click(screen.getByRole('button', { name: 'Try again' }))
    expect(refetch).toHaveBeenCalledOnce()
  })

  it('marks the sorted column and sorts another column ascending', () => {
    const onSortChange = renderTable(makeQuery())
    const name = screen.getByRole('columnheader', { name: /name/i })
    expect(name.getAttribute('aria-sort')).toBe('ascending')
    expect(
      screen
        .getByRole('columnheader', { name: /host/i })
        .getAttribute('aria-sort')
    ).toBeNull()

    fireEvent.click(screen.getByRole('button', { name: /host/i }))
    expect(onSortChange).toHaveBeenCalledWith({ sort: 'host', order: 'asc' })
  })

  it('flips the order when the sorted column is clicked', () => {
    const onSortChange = renderTable(makeQuery())
    fireEvent.click(screen.getByRole('button', { name: /name/i }))
    expect(onSortChange).toHaveBeenCalledWith({ sort: 'name', order: 'desc' })
  })

  it('renders an unsortable header without a button', () => {
    renderTable(makeQuery())
    expect(screen.queryByRole('button', { name: /^id$/i })).toBeNull()
    expect(screen.getByRole('columnheader', { name: 'Id' })).toBeDefined()
  })

  it('calls onRowClick with the row', () => {
    const onRowClick = vi.fn()
    renderTable(makeQuery(), { onRowClick })
    fireEvent.click(screen.getByText('Bravo'))
    expect(onRowClick).toHaveBeenCalledWith(ROWS[1])
  })

  it('shows a loading row and fetches the next page', () => {
    const fetchNextPage = vi.fn()
    renderTable(makeQuery({ hasNextPage: true, fetchNextPage }))
    expect(screen.getByText('Loading more...')).toBeDefined()
    expect(fetchNextPage).toHaveBeenCalled()
  })
})
