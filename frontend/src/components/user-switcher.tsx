import { useQuery, useQueryClient } from '@tanstack/react-query'
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@/components/ui/select'
import type { Role } from '@/lib/api'
import { useCurrentUserStore } from '@/lib/current-user-store'
import { useNoticeStore } from '@/lib/notice-store'
import { usersKey, usersQuery } from '@/lib/queries'

const roleLabel: Record<Role, string> = {
  requester: 'Requester',
  supervisor: 'Supervisor',
  department_manager: 'Department manager',
}

export function UserSwitcher() {
  const queryClient = useQueryClient()
  const currentUserId = useCurrentUserStore((s) => s.currentUserId)
  const setCurrentUserId = useCurrentUserStore((s) => s.setCurrentUserId)
  const dismissNotice = useNoticeStore((s) => s.dismiss)
  const { data: users = [] } = useQuery(usersQuery)

  const items = users.map((u) => ({ value: u.id, label: `${u.fullName} (${roleLabel[u.role]})` }))

  return (
    <div className="flex w-full items-center gap-3 pb-3 sm:w-auto md:pb-0">
      <span id="acting-as" className="text-sm whitespace-nowrap text-primary-foreground/70">
        Acting as
      </span>
      <Select
        items={items}
        value={currentUserId}
        onValueChange={(id) => {
          if (id === null || id === currentUserId) return
          setCurrentUserId(id)
          // A confirmation belongs to whoever did the action.
          dismissNotice()
          // Server data depends on who is acting, so drop every cached query
          // except the user list itself: it is the same for everyone, and
          // dropping it empties this Select, which then resets its value.
          queryClient.removeQueries({
            predicate: (query) => query.queryKey[0] !== usersKey[0],
          })
        }}
      >
        <SelectTrigger
          className="w-full max-w-72 border-primary-foreground/30 text-primary-foreground hover:border-primary-foreground/60 focus-visible:border-plate focus-visible:ring-plate/40 data-placeholder:text-primary-foreground/70 [&_svg]:text-primary-foreground/70!"
          aria-labelledby="acting-as"
        >
          <SelectValue placeholder="Choose a user" />
        </SelectTrigger>
        <SelectContent>
          {items.map((item) => (
            <SelectItem key={item.value} value={item.value}>
              {item.label}
            </SelectItem>
          ))}
        </SelectContent>
      </Select>
    </div>
  )
}
