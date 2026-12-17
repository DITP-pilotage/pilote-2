import { useQuery } from '@tanstack/react-query'

import { EmptyState } from '@/client/components/EmptyState'
import { RequestRow } from '@/client/components/RequestRow'
import { requestsQueryOptions } from '@/client/queries/requests'

export function RequestList({ source }: { source: string | undefined }) {
  const { data, isPending, isError } = useQuery(requestsQueryOptions({ source }))

  if (isPending) return null

  if (isError) {
    return (
      <div role="alert" className="rounded border border-danger bg-surface-raised p-6 text-sm">
        <p className="font-bold text-danger">La base du catcher ne répond pas.</p>
        <p className="mt-2 text-text-muted">
          Lancez <code className="font-mono text-text">docker compose up -d</code> dans{' '}
          <code className="font-mono text-text">apps/http-catcher</code>, puis rechargez la page.
        </p>
      </div>
    )
  }

  if (data.length === 0) return <EmptyState source={source} />

  return (
    <ul className="overflow-hidden rounded border border-border">
      {data.map((view) => (
        <RequestRow key={view.id} view={view} />
      ))}
    </ul>
  )
}
