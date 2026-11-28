import { useState } from 'react'
import { useMutation, useQueryClient } from '@tanstack/react-query'
import { cn } from 'cn'
import type { ColumnDef } from '@tanstack/react-table'
import { DataTable } from '@/components/data-table'
import { CriticalityMark, TagPlate } from '@/components/equipment-marks'
import { Button } from '@/components/ui/button'
import { Textarea } from '@/components/ui/textarea'
import { api } from '@/lib/api'
import type { PendingDeferralRequest, RequiredLevel } from '@/lib/api'
import { daysBetween, formatDate, pluralDays } from '@/lib/dates'
import { useNoticeStore } from '@/lib/notice-store'
import { deferralRequestsKey, equipmentKey } from '@/lib/queries'
import type { ListState } from '@/lib/use-list-state'

const levelLabel: Record<RequiredLevel, string> = {
  standard: 'Supervisor',
  over_limit: 'Department manager',
}

// Column ids are the API's sort keys; the API searches the equipment's tag,
// name and location, the reason and the requester's name.
const columns: ColumnDef<PendingDeferralRequest>[] = [
  {
    id: 'equipment',
    accessorFn: (r) => `${r.equipment.tagNo} ${r.equipment.name} ${r.equipment.location}`,
    header: 'Equipment',
    cell: ({ row }) => {
      const { equipment } = row.original
      return (
        <div className="flex items-start gap-3">
          <CriticalityMark level={equipment.criticality} />
          <div className="min-w-44 space-y-1 leading-tight">
            <TagPlate tagNo={equipment.tagNo} />
            <div className="font-medium">{equipment.name}</div>
            <div className="text-[0.8rem] text-steel">{equipment.location}</div>
          </div>
        </div>
      )
    },
  },
  {
    accessorKey: 'requestedDueDate',
    header: 'Requested date',
    cell: ({ row }) => <DateShift request={row.original} />,
  },
  {
    // Reason and requester share a cell.
    id: 'reason',
    accessorFn: (r) => `${r.reason} ${r.requester.fullName}`,
    header: 'Reason',
    enableSorting: false,
    cell: ({ row }) => (
      <div className="max-w-xs min-w-56 space-y-1">
        <p className="whitespace-pre-wrap">{row.original.reason}</p>
        <p className="text-[0.8rem] text-steel">Requested by {row.original.requester.fullName}</p>
      </div>
    ),
  },
  {
    accessorKey: 'requiredLevel',
    header: 'Decided by',
    // The level comes from policy 4.2 in code, so the API cannot sort by it.
    enableSorting: false,
    cell: ({ row }) =>
      row.original.requiredLevel === 'over_limit' ? (
        <div className="leading-tight">
          <div className="font-medium">{levelLabel.over_limit}</div>
          <div className="text-[0.8rem] text-steel">Over the policy 4.2 limit</div>
        </div>
      ) : (
        levelLabel.standard
      ),
  },
  {
    id: 'actions',
    header: () => <span className="sr-only">Actions</span>,
    enableSorting: false,
    cell: ({ row }) =>
      !row.original.canDecide ? (
        <span className="text-[0.8rem] text-steel">
          Waiting for a {levelLabel[row.original.requiredLevel].toLowerCase()}
        </span>
      ) : row.original.isExpired ? (
        <CloseAction request={row.original} />
      ) : (
        <DecisionActions request={row.original} />
      ),
  },
]

/** The new date, and how far it moves from the due date the request was made against. */
function DateShift({ request }: { request: PendingDeferralRequest }) {
  const days = daysBetween(request.previousDueDate, request.requestedDueDate)
  return (
    <div className="min-w-36 space-y-1 leading-tight">
      <div className={cn('font-medium', request.isExpired && 'text-alarm')}>
        {formatDate(request.requestedDueDate)}
      </div>
      <div className="text-[0.8rem] text-steel">
        {pluralDays(days)} after {formatDate(request.previousDueDate)}
      </div>
      {request.isExpired && (
        <div className="text-[0.8rem] font-semibold text-alarm">Expired, this date has passed</div>
      )}
    </div>
  )
}

/** Both lists go stale after a decision: approval moves the equipment's current due date. */
function useRefreshAfterDecision() {
  const queryClient = useQueryClient()
  const showNotice = useNoticeStore((s) => s.show)
  return async (notice: string) => {
    await Promise.all([
      queryClient.invalidateQueries({ queryKey: equipmentKey }),
      queryClient.invalidateQueries({ queryKey: deferralRequestsKey }),
    ])
    showNotice(notice, '/pending')
  }
}

/** An expired request can only be closed; closing is not a rejection and leaves the due date alone. */
function CloseAction({ request }: { request: PendingDeferralRequest }) {
  const refresh = useRefreshAfterDecision()
  const close = useMutation({
    mutationFn: api.closeDeferral,
    onSuccess: () => refresh(`Closed the ${request.equipment.tagNo} request as expired. Its due date is unchanged.`),
  })

  return (
    <div className="flex w-56 flex-col gap-2">
      <p className="text-[0.8rem] text-steel">
        It can no longer be approved or rejected. Close it so a new request can be made.
      </p>
      <div>
        <Button
          size="sm"
          variant="outline"
          disabled={close.isPending}
          onClick={() => close.mutate(request.id)}
        >
          {close.isPending ? 'Closing…' : 'Close as expired'}
        </Button>
      </div>
      {close.error && (
        <p role="alert" className="text-[0.8rem] font-medium text-alarm">
          {close.error.message}
        </p>
      )}
    </div>
  )
}

/** Approve, or reject with a note. The API enforces every rule; its message is shown as-is. */
function DecisionActions({ request }: { request: PendingDeferralRequest }) {
  const [rejecting, setRejecting] = useState(false)
  const [note, setNote] = useState('')
  const refresh = useRefreshAfterDecision()
  const approve = useMutation({
    mutationFn: api.approveDeferral,
    onSuccess: () =>
      refresh(
        `Approved. ${request.equipment.tagNo} is now due ${formatDate(request.requestedDueDate)}.`,
      ),
  })
  const reject = useMutation({
    mutationFn: api.rejectDeferral,
    onSuccess: () =>
      refresh(
        `Rejected. ${request.equipment.tagNo} stays due ${formatDate(request.equipment.currentDueDate)}.`,
      ),
  })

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
            placeholder="Tell the requester why"
            aria-label={`Rejection note for ${request.equipment.tagNo}`}
          />
          <div className="flex gap-2">
            <Button type="submit" size="sm" variant="destructive" disabled={busy}>
              {reject.isPending ? 'Rejecting…' : 'Reject request'}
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
            {approve.isPending ? 'Approving…' : 'Approve'}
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
        <p role="alert" className="text-[0.8rem] font-medium text-alarm">
          {error.message}
        </p>
      )}
    </div>
  )
}

export function PendingDeferralsTable({
  requests,
  total,
  list,
  isFetching,
}: {
  requests: PendingDeferralRequest[]
  total: number
  list: ListState
  isFetching: boolean
}) {
  return (
    <DataTable
      columns={columns}
      data={requests}
      total={total}
      list={list}
      isFetching={isFetching}
      filterPlaceholder="Filter by equipment, requester or reason"
      emptyMessage="No requests are waiting."
    />
  )
}
