import { Outlet, createRootRouteWithContext } from '@tanstack/react-router'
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
        <h1 className="text-lg font-semibold">Equipment Inspection Deferral</h1>
        <UserSwitcher />
      </header>
      <main className="mx-auto max-w-6xl p-6">
        <Outlet />
      </main>
    </>
  )
}
