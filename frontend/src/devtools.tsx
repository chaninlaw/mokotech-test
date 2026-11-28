import { TanStackDevtools } from '@tanstack/react-devtools'
import { ReactQueryDevtoolsPanel } from '@tanstack/react-query-devtools'
import { TanStackRouterDevtoolsPanel } from '@tanstack/react-router-devtools'
import { queryClient } from './lib/query-client'
import { router } from './router'

// Single devtools shell. Loaded lazily from main.tsx in dev only.
export default function Devtools() {
  return (
    <TanStackDevtools
      plugins={[
        {
          id: 'react-query',
          name: 'Query',
          render: <ReactQueryDevtoolsPanel client={queryClient} />,
        },
        {
          id: 'router',
          name: 'Router',
          render: <TanStackRouterDevtoolsPanel router={router} />,
        },
      ]}
    />
  )
}
