import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { EquipmentTable } from '@/components/equipment-table'
import { PageHeader, QueryState } from '@/components/page'
import type { Equipment } from '@/lib/api'
import { useCurrentUserStore } from '@/lib/current-user-store'
import { daysBetween, todayInBangkok } from '@/lib/dates'
import { equipmentQuery } from '@/lib/queries'

export const Route = createFileRoute('/')({
  component: EquipmentList,
})

const SOON_DAYS = 7

/** "2 overdue. 3 more due within 7 days." Counts only; the overdue flag is the API's. */
function summary(equipment: Equipment[]): string {
  const today = todayInBangkok()
  const overdue = equipment.filter((e) => e.isOverdue).length
  const soon = equipment.filter(
    (e) => !e.isOverdue && daysBetween(today, e.currentDueDate) <= SOON_DAYS,
  ).length
  const parts = [
    overdue === 0 ? 'Nothing is overdue.' : `${overdue} overdue.`,
    soon === 0 ? `Nothing else is due within ${SOON_DAYS} days.` : `${soon} more due within ${SOON_DAYS} days.`,
  ]
  return parts.join(' ')
}

function EquipmentList() {
  const currentUserId = useCurrentUserStore((s) => s.currentUserId)
  const { data, isPending, error } = useQuery({
    ...equipmentQuery,
    enabled: currentUserId !== null,
  })

  return (
    <section>
      <PageHeader title="Equipment">{data ? summary(data) : 'Inspection due dates for every asset.'}</PageHeader>
      {data ? (
        <EquipmentTable equipment={data} />
      ) : (
        <QueryState noUser={currentUserId === null} isPending={isPending} error={error} what="equipment" />
      )}
    </section>
  )
}
