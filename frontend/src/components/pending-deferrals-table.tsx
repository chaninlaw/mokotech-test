import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import type { ColumnDef } from '@tanstack/react-table'
import { DataTable } from '@/components/data-table'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { api } from '@/lib/api'
import type { PendingDeferralRequest, RequiredLevel } from '@/lib/api'
import { deferralRequestsKey, equipmentKey } from '@/lib/queries'

const levelLabel: Record<RequiredLevel, string> = {
  standard: 'Standard',
  over_limit: 'Over limit (manager)',
}

const columns: ColumnDef<PendingDeferralRequest>[] = [
  {
    id: 'equipment',
    accessorFn: (r) => `${r.equipment.tagNo} ${r.equipment.name}`,
    header: 'Equipment',
    cell: ({ row }) => (
      <div>
        <div className="font-medium">{row.original.equipment.tagNo}</div>
        <div className="text-xs text-muted-foreground">
          {row.original.equipment.name} · {row.original.equipment.location} · Criticality{' '}
          {row.original.equipment.criticality}
        </div>
      </div>
    ),
  },
  { id: 'requester', accessorFn: (r) => r.requester.fullName, header: 'Requester' },
  {
    id: 'currentDueDate',
    accessorFn: (r) => r.equipment.currentDueDate,
    header: 'Current due date',
    enableGlobalFilter: false,
    // YYYY-MM-DD sorts correctly as a plain string.
    sortingFn: 'text',
  },
  {
    accessorKey: 'requestedDueDate',
    header: 'Requested',
    enableGlobalFilter: false,
    sortingFn: 'text',
  },
  {
    accessorKey: 'reason',
    header: 'Reason',
    enableSorting: false,
    cell: ({ row }) => <p className="max-w-xs whitespace-pre-wrap">{row.original.reason}</p>,
  },
  {
    accessorKey: 'requiredLevel',
    header: 'Needs',
    enableGlobalFilter: false,
    cell: ({ row }) => levelLabel[row.original.requiredLevel],
  },
  {
    id: 'actions',
    header: () => <span className="sr-only">Actions</span>,
    enableSorting: false,
    enableGlobalFilter: false,
    cell: ({ row }) =>
      row.original.canDecide ? (
        <DecisionActions request={row.original} />
      ) : (
        <span className="text-xs text-muted-foreground">Not yours to decide</span>
      ),
  },
]

/** Approve, or reject with a note. The API enforces every rule; its message is shown as-is. */
function DecisionActions({ request }: { request: PendingDeferralRequest }) {
  const queryClient = useQueryClient()
  const [rejecting, setRejecting] = useState(false)
  const [note, setNote] = useState('')

  // Approval moves the equipment's current due date, so both lists go stale.
  const refresh = () =>
    Promise.all([
      queryClient.invalidateQueries({ queryKey: equipmentKey }),
      queryClient.invalidateQueries({ queryKey: deferralRequestsKey }),
    ])
  const approve = useMutation({ mutationFn: api.approveDeferral, onSuccess: refresh })
  const reject = useMutation({ mutationFn: api.rejectDeferral, onSuccess: refresh })

  const busy = approve.isPending || reject.isPending
  const error = approve.error ?? reject.error

  return (
    <div className="flex w-56 flex-col gap-2">
      {rejecting ? (
        <form
          className="flex flex-col gap-2"
          onSubmit={(e) => {
            e.preventDefault()
            reject.mutate({ id: request.id, decisionNote: note })
          }}
        >
          <Textarea
            required
            rows={2}
            value={note}
            onChange={(e) => setNote(e.target.value)}
            placeholder="Why it is rejected"
            aria-label={`Rejection note for ${request.equipment.tagNo}`}
          />
          <div className="flex gap-2">
            <Button type="submit" size="sm" variant="destructive" disabled={busy}>
              {reject.isPending ? 'Rejecting...' : 'Confirm reject'}
            </Button>
            <Button
              type="button"
              size="sm"
              variant="ghost"
              disabled={busy}
              onClick={() => {
                setRejecting(false)
                reject.reset()
              }}
            >
              Cancel
            </Button>
          </div>
        </form>
      ) : (
        <div className="flex gap-2">
          <Button size="sm" disabled={busy} onClick={() => approve.mutate(request.id)}>
            {approve.isPending ? 'Approving...' : 'Approve'}
          </Button>
          <Button
            size="sm"
            variant="outline"
            disabled={busy}
            onClick={() => {
              approve.reset()
              setRejecting(true)
            }}
          >
            Reject
          </Button>
        </div>
      )}
      {error && (
        <p role="alert" className="text-xs text-destructive">
          {error.message}
        </p>
      )}
    </div>
  )
}

const defaultSorting = [{ id: 'requestedDueDate', desc: false }]

export function PendingDeferralsTable({ requests }: { requests: PendingDeferralRequest[] }) {
  return (
    <DataTable
      columns={columns}
      data={requests}
      defaultSorting={defaultSorting}
      filterPlaceholder="Filter by equipment, requester or reason..."
      emptyMessage="No pending requests."
    />
  )
}
