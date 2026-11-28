import { StrictMode, Suspense, lazy } from 'react'
import { createRoot } from 'react-dom/client'
import { RouterProvider } from '@tanstack/react-router'
import { QueryClientProvider } from '@tanstack/react-query'
import './index.css'
import { router } from './router'
import { queryClient } from './lib/query-client'

// Dev only: the import.meta.env.DEV guard is statically false in production,
// so the bundler drops the lazy import and the devtools chunk never ships.
const Devtools = import.meta.env.DEV ? lazy(() => import('./devtools')) : null

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <QueryClientProvider client={queryClient}>
      <RouterProvider router={router} />
      {Devtools && (
        <Suspense fallback={null}>
          <Devtools />
        </Suspense>
      )}
    </QueryClientProvider>
  </StrictMode>,
)
