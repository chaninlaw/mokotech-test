import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import { useCurrentUserStore } from '@/lib/current-user-store'
import { usersQuery } from '@/lib/queries'

export function UserSwitcher() {
  const queryClient = useQueryClient()
  const currentUserId = useCurrentUserStore((s) => s.currentUserId)
  const setCurrentUserId = useCurrentUserStore((s) => s.setCurrentUserId)
  const { data: users = [] } = useQuery(usersQuery)

  const items = users.map((u) => ({ value: u.id, label: `${u.fullName} (${u.role})` }))

  return (
    <Select
      items={items}
      value={currentUserId}
      onValueChange={(id) => {
        setCurrentUserId(id)
        // Server data depends on who is acting; drop everything cached.
        queryClient.clear()
      }}
    >
      <SelectTrigger className="w-64" aria-label="Current user">
        <SelectValue placeholder="Select a user" />
      </SelectTrigger>
      <SelectContent>
        {items.map((item) => (
          <SelectItem key={item.value} value={item.value}>
            {item.label}
          </SelectItem>
        ))}
      </SelectContent>
    </Select>
  )
}
