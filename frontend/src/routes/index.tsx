import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { EquipmentTable } from '@/components/equipment-table'
import { PageHeader, QueryState } from '@/components/page'
import type { EquipmentSummary } from '@/lib/api'
import { useCurrentUserStore } from '@/lib/current-user-store'
import { equipmentQuery } from '@/lib/queries'
import { useListState } from '@/lib/use-list-state'

export const Route = createFileRoute('/')({
  component: EquipmentList,
})

const defaultSorting = [{ id: 'currentDueDate', desc: false }]

/** Matches the API's due-soon window. */
const SOON_DAYS = 7

/** "2 overdue. 3 more due within 7 days." The API counts every equipment, not just this page. */
function summary({ overdue, dueSoon: soon }: EquipmentSummary): string {
  const parts = [
    overdue === 0 ? 'Nothing is overdue.' : `${overdue} overdue.`,
    soon === 0 ? `Nothing else is due within ${SOON_DAYS} days.` : `${soon} more due within ${SOON_DAYS} days.`,
  ]
  return parts.join(' ')
}

function EquipmentList() {
  const currentUserId = useCurrentUserStore((s) => s.currentUserId)
  const list = useListState(defaultSorting)
  const { data, isPending, isPlaceholderData, error } = useQuery({
    ...equipmentQuery(list.params),
    enabled: currentUserId !== null,
  })

  return (
    <section>
      <PageHeader title="Equipment">
        {data ? summary(data.summary) : 'Inspection due dates for every asset.'}
      </PageHeader>
      {data ? (
        <EquipmentTable equipment={data.items} total={data.total} list={list} isFetching={isPlaceholderData} />
      ) : (
        <QueryState noUser={currentUserId === null} isPending={isPending} error={error} what="equipment" />
      )}
    </section>
  )
}
