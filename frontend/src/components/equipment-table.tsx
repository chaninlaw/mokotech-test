import { Link } from '@tanstack/react-router'
import type { ColumnDef } from '@tanstack/react-table'
import { DataTable } from '@/components/data-table'
import { CriticalityMark, DueDate, TagPlate } from '@/components/equipment-marks'
import { buttonVariants } from '@/components/ui/button'
import type { Equipment } from '@/lib/api'

const columns: ColumnDef<Equipment>[] = [
  { accessorKey: 'tagNo', header: 'Tag', cell: ({ row }) => <TagPlate tagNo={row.original.tagNo} /> },
  {
    // Name and location share a cell; both are searched by the filter, sorting goes by name.
    id: 'equipment',
    accessorFn: (e) => `${e.name} ${e.location}`,
    header: 'Equipment',
    cell: ({ row }) => (
      <div className="leading-tight">
        <div className="font-medium">{row.original.name}</div>
        <div className="text-[0.8rem] text-steel">{row.original.location}</div>
      </div>
    ),
  },
  {
    accessorKey: 'criticality',
    header: 'Criticality',
    // Criticality is excluded from the global filter (only tag, name, location are searched).
    enableGlobalFilter: false,
    cell: ({ row }) => <CriticalityMark level={row.original.criticality} />,
  },
  {
    accessorKey: 'currentDueDate',
    header: 'Inspection due',
    enableGlobalFilter: false,
    // YYYY-MM-DD sorts correctly as a plain string.
    sortingFn: 'text',
    cell: ({ row }) => <DueDate date={row.original.currentDueDate} isOverdue={row.original.isOverdue} />,
  },
  {
    id: 'actions',
    header: () => <span className="sr-only">Actions</span>,
    enableSorting: false,
    enableGlobalFilter: false,
    cell: ({ row }) => (
      <div className="text-right">
        <Link
          to="/equipment/$equipmentId/request"
          params={{ equipmentId: String(row.original.id) }}
          className={buttonVariants({ variant: 'outline', size: 'sm' })}
          aria-label={`Request deferral for ${row.original.tagNo}`}
        >
          Request deferral
        </Link>
      </div>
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
      filterPlaceholder="Filter by tag, name or location"
      emptyMessage="No equipment to show."
    />
  )
}
