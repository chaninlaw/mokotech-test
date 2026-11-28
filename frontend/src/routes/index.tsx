import { createFileRoute } from '@tanstack/react-router'
import { useQuery } from '@tanstack/react-query'
import { EquipmentTable } from '@/components/equipment-table'
import { useCurrentUserStore } from '@/lib/current-user-store'
import { equipmentQuery } from '@/lib/queries'

export const Route = createFileRoute('/')({
  component: EquipmentList,
})

function EquipmentList() {
  const currentUserId = useCurrentUserStore((s) => s.currentUserId)
  const { data, isPending, isError, error } = useQuery({
    ...equipmentQuery,
    enabled: currentUserId !== null,
  })

  return (
    <section className="space-y-4">
      <h2 className="text-xl font-semibold">Equipment</h2>
      {currentUserId === null ? (
        <p className="text-muted-foreground">Select a user (top right) to see equipment.</p>
      ) : isPending ? (
        <p className="text-muted-foreground">Loading...</p>
      ) : isError ? (
        <p className="text-destructive">{error.message}</p>
      ) : (
        <EquipmentTable equipment={data} />
      )}
    </section>
  )
}
