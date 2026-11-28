import { Link } from '@tanstack/react-router'
import type { ColumnDef } from '@tanstack/react-table'
import { DataTable } from '@/components/data-table'
import { CriticalityMark, DueDate, TagPlate } from '@/components/equipment-marks'
import { buttonVariants } from '@/components/ui/button'
import type { Equipment } from '@/lib/api'
import type { ListState } from '@/lib/use-list-state'

// Column ids are the API's sort keys; the API searches tag, name and location.
const columns: ColumnDef<Equipment>[] = [
  { accessorKey: 'tagNo', header: 'Tag', cell: ({ row }) => <TagPlate tagNo={row.original.tagNo} /> },
  {
    // Name and location share a cell; sorting goes by name, then location.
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
    cell: ({ row }) => <CriticalityMark level={row.original.criticality} />,
  },
  {
    accessorKey: 'currentDueDate',
    header: 'Inspection due',
    cell: ({ row }) => <DueDate date={row.original.currentDueDate} isOverdue={row.original.isOverdue} />,
  },
  {
    id: 'actions',
    header: () => <span className="sr-only">Actions</span>,
    enableSorting: false,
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

export function EquipmentTable({
  equipment,
  total,
  list,
  isFetching,
}: {
  equipment: Equipment[]
  total: number
  list: ListState
  isFetching: boolean
}) {
  return (
    <DataTable
      columns={columns}
      data={equipment}
      total={total}
      list={list}
      isFetching={isFetching}
      filterPlaceholder="Filter by tag, name or location"
      emptyMessage="No equipment to show."
    />
  )
}
