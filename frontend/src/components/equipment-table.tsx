import { Link } from '@tanstack/react-router'
import type { ColumnDef } from '@tanstack/react-table'
import { DataTable } from '@/components/data-table'
import { buttonVariants } from '@/components/ui/button'
import type { Equipment } from '@/lib/api'

const columns: ColumnDef<Equipment>[] = [
  { accessorKey: 'tagNo', header: 'Tag', cell: ({ row }) => <span className="font-medium">{row.original.tagNo}</span> },
  { accessorKey: 'name', header: 'Name' },
  { accessorKey: 'location', header: 'Location' },
  // Criticality is excluded from the global filter (only tag, name, location are searched).
  { accessorKey: 'criticality', header: 'Criticality', enableGlobalFilter: false },
  {
    accessorKey: 'currentDueDate',
    header: 'Current due date',
    enableGlobalFilter: false,
    // YYYY-MM-DD sorts correctly as a plain string.
    sortingFn: 'text',
    cell: ({ row }) => (
      <span className={row.original.isOverdue ? 'font-medium text-destructive' : undefined}>
        {row.original.currentDueDate}
        {row.original.isOverdue && (
          <span className="ml-2 rounded-full bg-destructive/10 px-2 py-0.5 text-xs">Overdue</span>
        )}
      </span>
    ),
  },
  {
    id: 'actions',
    header: () => <span className="sr-only">Actions</span>,
    enableSorting: false,
    enableGlobalFilter: false,
    cell: ({ row }) => (
      <Link
        to="/equipment/$equipmentId/request"
        params={{ equipmentId: String(row.original.id) }}
        className={buttonVariants({ variant: 'outline', size: 'sm' })}
      >
        Request deferral
      </Link>
    ),
  },
]

const defaultSorting = [{ id: 'currentDueDate', desc: false }]

export function EquipmentTable({ equipment }: { equipment: Equipment[] }) {
  return (
    <DataTable
      columns={columns}
      data={equipment}
      defaultSorting={defaultSorting}
      filterPlaceholder="Filter by tag, name or location..."
      emptyMessage="No equipment."
    />
  )
}
