import type { ReactNode } from 'react'

export function PageHeader({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <div className="mb-6 space-y-1">
      <h1 className="text-4xl leading-none font-semibold tracking-tight">{title}</h1>
      {children && <p className="max-w-prose text-steel">{children}</p>}
    </div>
  )
}

/** The non-data states every page shares: no user picked, loading, or a failed load. */
export function QueryState({
  noUser,
  isPending,
  error,
  what,
}: {
  noUser: boolean
  isPending: boolean
  error: Error | null
  what: string
}) {
  if (noUser) {
    return (
      <p className="rounded-md border border-dashed border-input bg-card px-4 py-6 text-steel">
        Choose who you are acting as in the top bar to see {what}.
      </p>
    )
  }
  if (error) {
    return (
      <p role="alert" className="rounded-md border-l-4 border-l-alarm bg-card px-4 py-3 text-alarm">
        Could not load {what}: {error.message}
      </p>
    )
  }
  if (isPending) return <p className="text-steel">Loading {what}…</p>
  return null
}
