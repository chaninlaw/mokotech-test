import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { PageHeader, QueryState } from '@/components/page'
import { PendingDeferralsTable } from '@/components/pending-deferrals-table'
import { useCurrentUserStore } from '@/lib/current-user-store'
import { pendingDeferralsQuery } from '@/lib/queries'

export const Route = createFileRoute('/pending')({
  component: PendingList,
})

function PendingList() {
  const currentUserId = useCurrentUserStore((s) => s.currentUserId)
  const { data, isPending, error } = useQuery({
    ...pendingDeferralsQuery,
    enabled: currentUserId !== null,
  })
  const yours = data?.filter((r) => r.canDecide).length ?? 0

  return (
    <section>
      <PageHeader title="Pending requests">
        {!data
          ? 'Deferral requests waiting for a decision.'
          : data.length === 0
            ? 'Nothing is waiting for a decision.'
            : yours === 0
              ? `${data.length} waiting. None of them are yours to decide.`
              : `${data.length} waiting. ${yours === data.length ? 'You can decide all of them.' : `You can decide ${yours}.`}`}
      </PageHeader>
      {data ? (
        <PendingDeferralsTable requests={data} />
      ) : (
        <QueryState noUser={currentUserId === null} isPending={isPending} error={error} what="pending requests" />
      )}
    </section>
  )
}
