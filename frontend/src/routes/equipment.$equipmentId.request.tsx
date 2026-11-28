import { useState } from 'react'
import type { FormEvent } from 'react'
import { Link, createFileRoute, useNavigate } from '@tanstack/react-router'
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { ChevronLeft } from 'lucide-react'
import { CriticalityMark, DueDate, TagPlate } from '@/components/equipment-marks'
import { PageHeader, QueryState } from '@/components/page'
import { Button, buttonVariants } from '@/components/ui/button'
import { Input } from '@/components/ui/input'
import { Label } from '@/components/ui/label'
import { Textarea } from '@/components/ui/textarea'
import { ApiError, api } from '@/lib/api'
import type { Equipment } from '@/lib/api'
import { useCurrentUserStore } from '@/lib/current-user-store'
import { daysBetween, formatDate, pluralDays } from '@/lib/dates'
import { useNoticeStore } from '@/lib/notice-store'
import { deferralRequestsKey, equipmentByIdQuery, equipmentKey } from '@/lib/queries'

export const Route = createFileRoute('/equipment/$equipmentId/request')({
  component: RequestDeferralPage,
})

function RequestDeferralPage() {
  const { equipmentId } = Route.useParams()
  const currentUserId = useCurrentUserStore((s) => s.currentUserId)
  // Only digits reach the API; anything else is an unknown id here.
  const id = /^\d+$/.test(equipmentId) ? Number(equipmentId) : null
  const { data: equipment, isPending, error } = useQuery({
    ...equipmentByIdQuery(id ?? 0),
    enabled: currentUserId !== null && id !== null,
    // A 404 will not turn into a 200 on retry.
    retry: (count, err) => !(err instanceof ApiError && err.status === 404) && count < 3,
  })
  const notFound = id === null || (error instanceof ApiError && error.status === 404)

  return (
    <section>
      <Link
        to="/"
        className="mb-4 inline-flex items-center gap-1 text-sm text-steel hover:text-foreground hover:underline"
      >
        <ChevronLeft className="size-4" />
        Equipment
      </Link>
      <PageHeader title="Request a deferral">
        Ask for a later inspection date. A supervisor or department manager decides.
      </PageHeader>
      {notFound && currentUserId !== null ? (
        <p role="alert" className="rounded-md border-l-4 border-l-alarm bg-card px-4 py-3 text-alarm">
          There is no equipment with id {equipmentId}.
        </p>
      ) : equipment ? (
        // Keyed so switching equipment or user starts a fresh form.
        <RequestDeferralForm key={`${equipment.id}:${currentUserId}`} equipment={equipment} />
      ) : (
        <QueryState noUser={currentUserId === null} isPending={isPending} error={error} what="this equipment" />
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
  const showNotice = useNoticeStore((s) => s.show)
  const [requestedDueDate, setRequestedDueDate] = useState('')
  const [reason, setReason] = useState('')

  const submit = useMutation({
    mutationFn: api.submitDeferral,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: equipmentKey }),
        queryClient.invalidateQueries({ queryKey: deferralRequestsKey }),
      ])
      showNotice(
        `Request submitted for ${equipment.tagNo}. It is waiting for a decision on Pending requests.`,
        '/',
      )
      await navigate({ to: '/' })
    },
  })

  const onSubmit = (e: FormEvent) => {
    e.preventDefault()
    // The API is the source of truth for every rule; it answers with a message we show as-is.
    submit.mutate({ equipmentId: equipment.id, requestedDueDate, reason })
  }

  const shift = requestedDueDate ? daysBetween(equipment.currentDueDate, requestedDueDate) : null

  return (
    <div className="grid gap-6 lg:grid-cols-[20rem_minmax(0,40rem)] lg:items-start">
      <aside className="space-y-4 rounded-md border bg-card p-5">
        <TagPlate tagNo={equipment.tagNo} size="lg" />
        <div>
          <h2 className="text-2xl leading-tight font-semibold">{equipment.name}</h2>
          <p className="text-steel">{equipment.location}</p>
        </div>
        <dl className="grid grid-cols-[max-content_1fr] items-center gap-x-4 gap-y-3 border-t pt-4 text-sm">
          <dt className="text-steel">Criticality</dt>
          <dd>
            <CriticalityMark level={equipment.criticality} />
          </dd>
          <dt className="text-steel">Inspection due</dt>
          <dd>
            <DueDate date={equipment.currentDueDate} isOverdue={equipment.isOverdue} />
          </dd>
        </dl>
      </aside>

      <form onSubmit={onSubmit} className="space-y-6 rounded-md border bg-card p-5 sm:p-6">
        <div className="space-y-2">
          <Label htmlFor="requested-due-date">New inspection date</Label>
          <Input
            id="requested-due-date"
            type="date"
            required
            min={dayAfter(equipment.currentDueDate)}
            value={requestedDueDate}
            onChange={(e) => setRequestedDueDate(e.target.value)}
            aria-describedby="date-shift"
            className="h-10 w-52 bg-background text-base"
          />
          <p id="date-shift" className="text-sm text-steel" aria-live="polite">
            {shift === null || shift <= 0 ? (
              `Pick a date after ${formatDate(equipment.currentDueDate)}.`
            ) : (
              <>
                Moves the inspection{' '}
                <span className="font-heading text-lg font-bold text-foreground">{pluralDays(shift)}</span> later, from{' '}
                {formatDate(equipment.currentDueDate)} to {formatDate(requestedDueDate)}.
              </>
            )}
          </p>
        </div>

        {equipment.criticality === 'A' && (
          <p className="rounded-md border-l-4 border-l-foreground bg-background px-4 py-3 text-sm">
            Criticality A, policy 4.2: a department manager decides instead of a supervisor when the new date is
            more than 30 days past this cycle&apos;s original due date, or when this cycle already has an approved
            deferral.
          </p>
        )}

        <div className="space-y-2">
          <Label htmlFor="reason">Reason</Label>
          <Textarea
            id="reason"
            required
            rows={4}
            value={reason}
            onChange={(e) => setReason(e.target.value)}
            placeholder="Why the inspection cannot happen on time"
            className="bg-background"
          />
        </div>

        {submit.isError && (
          <p role="alert" className="rounded-md border-l-4 border-l-alarm bg-background px-4 py-3 text-sm font-medium text-alarm">
            {submit.error.message}
          </p>
        )}

        <div className="flex gap-2">
          <Button type="submit" size="lg" disabled={submit.isPending}>
            {submit.isPending ? 'Submitting…' : 'Submit request'}
          </Button>
          <Link to="/" className={buttonVariants({ variant: 'outline', size: 'lg' })}>
            Cancel
          </Link>
        </div>
      </form>
    </div>
  )
}
