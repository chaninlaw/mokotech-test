import { Link, Outlet, createRootRouteWithContext, useLocation } from '@tanstack/react-router'
import type { QueryClient } from '@tanstack/react-query'
import { X } from 'lucide-react'
import { UserSwitcher } from '@/components/user-switcher'
import { useNoticeStore } from '@/lib/notice-store'

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  component: RootLayout,
  notFoundComponent: () => (
    <div className="space-y-2">
      <h2 className="text-3xl font-semibold">Page not found</h2>
      <Link to="/" className="text-ring underline underline-offset-4">
        Go to the equipment list
      </Link>
    </div>
  ),
})

const navLink =
  'relative py-3 whitespace-nowrap md:py-4 text-primary-foreground/70 hover:text-primary-foreground focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-plate [&.active]:text-primary-foreground [&.active]:after:absolute [&.active]:after:inset-x-0 [&.active]:after:bottom-0 [&.active]:after:h-[3px] [&.active]:after:bg-plate'

function RootLayout() {
  return (
    <>
      <header className="bg-primary text-primary-foreground">
        <div className="mx-auto flex max-w-6xl flex-wrap items-center justify-between gap-x-8 gap-y-2 px-4 pt-3 sm:px-6 md:pt-0">
          <div className="flex flex-wrap items-center gap-x-8">
            <span className="font-heading text-xl font-bold tracking-wide whitespace-nowrap">Inspection deferrals</span>
            <nav className="flex gap-6 font-heading text-[1.05rem] font-semibold tracking-wide">
              <Link to="/" activeOptions={{ exact: true }} className={navLink}>
                Equipment
              </Link>
              <Link to="/pending" className={navLink}>
                Pending requests
              </Link>
            </nav>
          </div>
          <UserSwitcher />
        </div>
      </header>
      <main className="mx-auto max-w-6xl px-4 py-8 sm:px-6">
        <NoticeBar />
        <Outlet />
      </main>
    </>
  )
}

/** Confirms the last action on the page it happened on, then gets out of the way. */
function NoticeBar() {
  const pathname = useLocation({ select: (l) => l.pathname })
  const notice = useNoticeStore((s) => s.notice)
  const dismiss = useNoticeStore((s) => s.dismiss)
  const visible = notice !== null && notice.path === pathname

  return (
    <div role="status" aria-live="polite">
      {visible && (
        <div className="mb-6 flex items-start justify-between gap-4 rounded-md border-l-4 border-l-plate bg-card px-4 py-3 shadow-[0_1px_0_var(--border)]">
          <p className="font-medium">{notice.text}</p>
          <button
            type="button"
            onClick={dismiss}
            aria-label="Dismiss"
            className="-m-1 rounded p-1 text-steel hover:text-foreground focus-visible:outline-2 focus-visible:outline-ring"
          >
            <X className="size-4" />
          </button>
        </div>
      )}
    </div>
  )
}
