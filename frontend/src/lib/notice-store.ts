import { create } from 'zustand'

interface Notice {
  text: string
  /** The page the notice belongs to; it shows only while that page is open. */
  path: string
}

interface NoticeState {
  notice: Notice | null
  show: (text: string, path: string) => void
  dismiss: () => void
}

/** One confirmation line after an action, e.g. "Approved PSV-1002." Not persisted. */
export const useNoticeStore = create<NoticeState>()((set) => ({
  notice: null,
  show: (text, path) => set({ notice: { text, path } }),
  dismiss: () => set({ notice: null }),
}))
