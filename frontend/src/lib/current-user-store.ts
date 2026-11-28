import { create } from 'zustand'
import { persist } from 'zustand/middleware'

interface CurrentUserState {
  /** The user every API call acts as (sent as X-User-Id); null until picked. */
  currentUserId: number | null
  setCurrentUserId: (id: number | null) => void
}

export const useCurrentUserStore = create<CurrentUserState>()(
  persist(
    (set) => ({
      currentUserId: null,
      setCurrentUserId: (currentUserId) => set({ currentUserId }),
    }),
    { name: 'current-user' },
  ),
)
