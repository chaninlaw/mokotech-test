import { useState } from 'react'
import type { OnChangeFn, PaginationState, SortingState, Updater } from '@tanstack/react-table'
import type { ListParams } from './api'

export interface ListState {
  sorting: SortingState
  onSortingChange: OnChangeFn<SortingState>
  pagination: PaginationState
  onPaginationChange: OnChangeFn<PaginationState>
  /** Search text as sent to the API (the table debounces typing). */
  filter: string
  onFilterChange: (filter: string) => void
  /** What to send to the list endpoint. */
  params: ListParams
}

const apply = <T,>(updater: Updater<T>, old: T): T =>
  typeof updater === 'function' ? (updater as (old: T) => T)(old) : updater

/**
 * Sort, search and page state for a server-paged table, and the API params
 * it maps to. Changing the sort or the search goes back to the first page.
 */
export function useListState(defaultSorting: SortingState = [], pageSize = 10): ListState {
  const [sorting, setSorting] = useState(defaultSorting)
  const [filter, setFilter] = useState('')
  const [pagination, setPagination] = useState<PaginationState>({ pageIndex: 0, pageSize })
  const toFirstPage = () => setPagination((p) => ({ ...p, pageIndex: 0 }))

  const [sort] = sorting
  return {
    sorting,
    onSortingChange: (updater) => {
      setSorting((old) => apply(updater, old))
      toFirstPage()
    },
    pagination,
    onPaginationChange: (updater) => setPagination((old) => apply(updater, old)),
    filter,
    onFilterChange: (next) => {
      setFilter(next)
      toFirstPage()
    },
    params: {
      page: pagination.pageIndex + 1,
      pageSize: pagination.pageSize,
      q: filter.trim() || undefined,
      sort: sort ? `${sort.desc ? '-' : ''}${sort.id}` : undefined,
    },
  }
}
