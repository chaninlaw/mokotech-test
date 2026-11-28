import { useEffect, useEffectEvent, useState } from 'react'
import { flexRender, getCoreRowModel, useReactTable } from '@tanstack/react-table'
import type { ColumnDef } from '@tanstack/react-table'
import { cn } from 'cn'
import { ArrowDown, ArrowUp, ArrowUpDown } from 'lucide-react'
import { Button } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from '@/components/ui/table'
import type { ListState } from '@/lib/use-list-state'

const FILTER_DELAY_MS = 300

interface DataTableProps<TData extends { id: number }, TValue> {
  /**
   * Must be a stable reference (memoized or module-level). Column ids are the
   * API's sort keys; set enableSorting: false on any column the API cannot sort.
   */
  columns: ColumnDef<TData, TValue>[]
  /** The rows of the current page. */
  data: TData[]
  /** Rows matching the search, across every page. */
  total: number
  /** Sort, search and page state, from useListState. */
  list: ListState
  /** A newer page is loading; the current one stays on screen, dimmed. */
  isFetching?: boolean
  filterPlaceholder?: string
  emptyMessage?: string
}

/** Data table for a server-paged list: the API sorts, searches and pages; this only shows one page. */
export function DataTable<TData extends { id: number }, TValue>({
  columns,
  data,
  total,
  list,
  isFetching = false,
  filterPlaceholder = 'Filter...',
  emptyMessage = 'No results.',
}: DataTableProps<TData, TValue>) {
  const table = useReactTable({
    data,
    columns,
    rowCount: total,
    // Rows keep their identity across pages and sorts, so per-row state (an open
    // reject form, a typed note) never moves onto a different request.
    getRowId: (row) => String(row.id),
    // The API sorts by one column.
    enableMultiSort: false,
    state: { sorting: list.sorting, pagination: list.pagination },
    onSortingChange: list.onSortingChange,
    onPaginationChange: list.onPaginationChange,
    manualSorting: true,
    manualPagination: true,
    manualFiltering: true,
    getCoreRowModel: getCoreRowModel(),
  })

  // Typing updates the box at once; the API is asked once typing pauses.
  const [filterInput, setFilterInput] = useState(list.filter)
  const sendFilter = useEffectEvent((value: string) => {
    if (value !== list.filter) list.onFilterChange(value)
  })
  useEffect(() => {
    const timer = setTimeout(() => sendFilter(filterInput), FILTER_DELAY_MS)
    return () => clearTimeout(timer)
  }, [filterInput])

  const pageCount = Math.max(table.getPageCount(), 1)
  const pageIndex = list.pagination.pageIndex

  // A decision can empty the last page; step back to the new last page.
  const toLastPage = useEffectEvent(() => table.setPageIndex(pageCount - 1))
  useEffect(() => {
    if (!isFetching && pageIndex >= pageCount) toLastPage()
  }, [isFetching, pageIndex, pageCount])

  return (
    <div className="overflow-hidden rounded-md border bg-card">
      <div className="border-b px-4 py-3">
        <Input
          type="search"
          value={filterInput}
          onChange={(e) => setFilterInput(e.target.value)}
          placeholder={filterPlaceholder}
          aria-label={filterPlaceholder}
          className="max-w-sm bg-background"
        />
      </div>
      <Table className={cn('transition-opacity', isFetching && 'opacity-60')} aria-busy={isFetching}>
        <TableHeader>
          {table.getHeaderGroups().map((headerGroup) => (
            <TableRow key={headerGroup.id} className="hover:bg-transparent">
              {headerGroup.headers.map((header) => {
                const canSort = header.column.getCanSort()
                const sorted = header.column.getIsSorted()
                return (
                  <TableHead
                    key={header.id}
                    className="h-10 px-4 text-[0.8rem] font-medium text-steel"
                    aria-sort={
                      sorted === 'asc' ? 'ascending' : sorted === 'desc' ? 'descending' : undefined
                    }
                  >
                    {header.isPlaceholder ? null : canSort ? (
                      <Button
                        variant="ghost"
                        size="sm"
                        className={cn('-ml-2.5 text-[0.8rem] font-medium', sorted ? 'text-foreground' : 'text-steel')}
                        onClick={header.column.getToggleSortingHandler()}
                      >
                        {flexRender(header.column.columnDef.header, header.getContext())}
                        {sorted === 'asc' ? (
                          <ArrowUp />
                        ) : sorted === 'desc' ? (
                          <ArrowDown />
                        ) : (
                          <ArrowUpDown className="opacity-40" />
                        )}
                      </Button>
                    ) : (
                      flexRender(header.column.columnDef.header, header.getContext())
                    )}
                  </TableHead>
                )
              })}
            </TableRow>
          ))}
        </TableHeader>
        <TableBody>
          {table.getRowModel().rows.length ? (
            table.getRowModel().rows.map((row) => (
              <TableRow key={row.id} className="hover:bg-background/60">
                {row.getVisibleCells().map((cell) => (
                  <TableCell key={cell.id} className="px-4 py-3 whitespace-normal">
                    {flexRender(cell.column.columnDef.cell, cell.getContext())}
                  </TableCell>
                ))}
              </TableRow>
            ))
          ) : (
            <TableRow className="hover:bg-transparent">
              <TableCell colSpan={columns.length} className="h-24 text-center text-steel">
                {list.filter ? `Nothing matches “${list.filter}”.` : emptyMessage}
              </TableCell>
            </TableRow>
          )}
        </TableBody>
      </Table>
      <div className="flex flex-wrap items-center justify-between gap-4 border-t px-4 py-3 text-sm text-steel">
        <span>
          {total} {total === 1 ? 'row' : 'rows'}
        </span>
        <div className="flex items-center gap-2">
          <span>
            Page {pageIndex + 1} of {pageCount}
          </span>
          <Button
            variant="outline"
            size="sm"
            onClick={() => table.previousPage()}
            disabled={!table.getCanPreviousPage()}
          >
            Previous
          </Button>
          <Button
            variant="outline"
            size="sm"
            onClick={() => table.nextPage()}
            disabled={!table.getCanNextPage()}
          >
            Next
          </Button>
        </div>
      </div>
    </div>
  )
}
