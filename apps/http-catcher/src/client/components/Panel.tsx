import type { ReactNode } from 'react'

export function Panel({
  title,
  hint,
  children,
}: {
  title: string
  hint?: string
  children: ReactNode
}) {
  return (
    <section className="rounded border border-border bg-surface p-4">
      <header className="mb-3 flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <h2 className="text-ui font-bold">{title}</h2>
        {hint === undefined ? null : <p className="text-ui text-text-muted">{hint}</p>}
      </header>
      {children}
    </section>
  )
}
