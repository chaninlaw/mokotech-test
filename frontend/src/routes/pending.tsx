import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { PendingDeferralsTable } from '@/components/pending-deferrals-table'
import { useCurrentUserStore } from '@/lib/current-user-store'
import { pendingDeferralsQuery } from '@/lib/queries'

export const Route = createFileRoute('/pending')({
  component: PendingList,
})

function PendingList() {
  const currentUserId = useCurrentUserStore((s) => s.currentUserId)
  const { data, isPending, isError, error } = useQuery({
    ...pendingDeferralsQuery,
    enabled: currentUserId !== null,
  })

  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold">Pending requests</h2>
      {currentUserId === null ? (
        <p className="text-muted-foreground">Select a user (top right) to see pending requests.</p>
      ) : isPending ? (
        <p className="text-muted-foreground">Loading...</p>
      ) : isError ? (
        <p className="text-destructive">{error.message}</p>
      ) : (
        <PendingDeferralsTable requests={data} />
      )}
    </section>
  )
}
