import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { PageHeader, QueryState } from '@/components/page'
import { PendingDeferralsTable } from '@/components/pending-deferrals-table'
import { useCurrentUserStore } from '@/lib/current-user-store'
import { pendingDeferralsQuery } from '@/lib/queries'
import { useListState } from '@/lib/use-list-state'

export const Route = createFileRoute('/pending')({
  component: PendingList,
})

const defaultSorting = [{ id: 'requestedDueDate', desc: false }]

function PendingList() {
  const currentUserId = useCurrentUserStore((s) => s.currentUserId)
  const list = useListState(defaultSorting)
  const { data, isPending, isPlaceholderData, error } = useQuery({
    ...pendingDeferralsQuery(list.params),
    enabled: currentUserId !== null,
  })
  // Counts over every pending request, not just this page or search.
  const waiting = data?.summary.pending ?? 0
  const yours = data?.summary.decidable ?? 0

  return (
    <section>
      <PageHeader title="Pending requests">
        {!data
          ? 'Deferral requests waiting for a decision.'
          : waiting === 0
            ? 'Nothing is waiting for a decision.'
            : yours === 0
              ? `${waiting} waiting. None of them are yours to decide.`
              : `${waiting} waiting. ${yours === waiting ? 'You can decide all of them.' : `You can decide ${yours}.`}`}
      </PageHeader>
      {data ? (
        <PendingDeferralsTable
          requests={data.items}
          total={data.total}
          list={list}
          isFetching={isPlaceholderData}
        />
      ) : (
        <QueryState noUser={currentUserId === null} isPending={isPending} error={error} what="pending requests" />
      )}
    </section>
  )
}
