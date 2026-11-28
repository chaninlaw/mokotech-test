import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { api } from '@/lib/api'
import type { Equipment } from '@/lib/api'
import { useCurrentUserStore } from '@/lib/current-user-store'
import { deferralRequestsKey, equipmentKey, equipmentQuery } from '@/lib/queries'

export const Route = createFileRoute('/equipment/$equipmentId/request')({
  component: RequestDeferralPage,
})

function RequestDeferralPage() {
  const { equipmentId } = Route.useParams()
  const currentUserId = useCurrentUserStore((s) => s.currentUserId)
  // There is no single-item endpoint; the list is small and usually cached already.
  const { data, isPending, isError, error } = useQuery({
    ...equipmentQuery,
    enabled: currentUserId !== null,
  })
  const equipment = data?.find((e) => String(e.id) === equipmentId)

  return (
    <section className="max-w-xl space-y-4">
      <Link to="/" className="text-sm text-muted-foreground hover:underline">
        ← Back to equipment
      </Link>
      <h2 className="text-xl font-semibold">Request deferral</h2>
      {currentUserId === null ? (
        <p className="text-muted-foreground">Select a user (top right) to request a deferral.</p>
      ) : isPending ? (
        <p className="text-muted-foreground">Loading...</p>
      ) : isError ? (
        <p className="text-destructive">{error.message}</p>
      ) : !equipment ? (
        <p className="text-destructive">Equipment {equipmentId} not found.</p>
      ) : (
        // Keyed so switching equipment or user starts a fresh form.
        <RequestDeferralForm key={`${equipment.id}:${currentUserId}`} equipment={equipment} />
      )}
    </section>
  )
}

/** The next calendar day of a YYYY-MM-DD date; the new date must be after the current due date. */
function dayAfter(date: string): string {
  const d = new Date(`${date}T00:00:00Z`)
  d.setUTCDate(d.getUTCDate() + 1)
  return d.toISOString().slice(0, 10)
}

function RequestDeferralForm({ equipment }: { equipment: Equipment }) {
  const queryClient = useQueryClient()
  const navigate = useNavigate()
  const [requestedDueDate, setRequestedDueDate] = useState('')
  const [reason, setReason] = useState('')

  const submit = useMutation({
    mutationFn: api.submitDeferral,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: equipmentKey }),
        queryClient.invalidateQueries({ queryKey: deferralRequestsKey }),
      ])
      await navigate({ to: '/' })
    },
  })

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    // The API is the source of truth for every rule; it answers with a message we show as-is.
    submit.mutate({ equipmentId: equipment.id, requestedDueDate, reason })
  }

  return (
    <form onSubmit={onSubmit} className="space-y-4">
      <dl className="grid grid-cols-[max-content_1fr] gap-x-4 gap-y-1 text-sm">
        <dt className="text-muted-foreground">Equipment</dt>
        <dd className="font-medium">
          {equipment.tagNo} · {equipment.name}
        </dd>
        <dt className="text-muted-foreground">Location</dt>
        <dd>{equipment.location}</dd>
        <dt className="text-muted-foreground">Criticality</dt>
        <dd>{equipment.criticality}</dd>
        <dt className="text-muted-foreground">Current due date</dt>
        <dd className={equipment.isOverdue ? 'font-medium text-destructive' : undefined}>
          {equipment.currentDueDate}
          {equipment.isOverdue && ' (overdue)'}
        </dd>
      </dl>

      <div className="space-y-2">
        <Label htmlFor="requested-due-date">New due date</Label>
        <Input
          id="requested-due-date"
          type="date"
          required
          min={dayAfter(equipment.currentDueDate)}
          value={requestedDueDate}
          onChange={(e) => setRequestedDueDate(e.target.value)}
          className="w-48"
        />
      </div>

      <div className="space-y-2">
        <Label htmlFor="reason">Reason</Label>
        <Textarea
          id="reason"
          required
          rows={4}
          value={reason}
          onChange={(e) => setReason(e.target.value)}
          placeholder="Why the inspection cannot happen on time"
        />
      </div>

      {submit.isError && (
        <p role="alert" className="rounded-lg bg-destructive/10 px-3 py-2 text-sm text-destructive">
          {submit.error.message}
        </p>
      )}

      <div className="flex gap-2">
        <Button type="submit" disabled={submit.isPending}>
          {submit.isPending ? 'Submitting...' : 'Submit request'}
        </Button>
        <Link to="/" className={buttonVariants({ variant: 'outline' })}>
          Cancel
        </Link>
      </div>
    </form>
  )
}
