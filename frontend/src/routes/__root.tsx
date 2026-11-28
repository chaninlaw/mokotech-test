import { Link, Outlet, createRootRouteWithContext } from '@tanstack/react-router'
import type { QueryClient } from '@tanstack/react-query'
import { UserSwitcher } from '@/components/user-switcher'

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  component: RootLayout,
  notFoundComponent: () => <p className="p-6">Page not found.</p>,
})

function RootLayout() {
  return (
    <>
      <header className="flex items-center justify-between border-b px-6 py-3">
        <div className="flex items-center gap-6">
          <h1 className="text-lg font-semibold">Equipment Inspection Deferral</h1>
          <nav className="flex gap-4 text-sm">
            <Link
              to="/"
              activeOptions={{ exact: true }}
              className="text-muted-foreground hover:text-foreground [&.active]:font-medium [&.active]:text-foreground"
            >
              Equipment
            </Link>
            <Link
              to="/pending"
              className="text-muted-foreground hover:text-foreground [&.active]:font-medium [&.active]:text-foreground"
            >
              Pending requests
            </Link>
          </nav>
        </div>
        <UserSwitcher />
      </header>
      <main className="mx-auto max-w-6xl p-6">
        <Outlet />
      </main>
    </>
  )
}
