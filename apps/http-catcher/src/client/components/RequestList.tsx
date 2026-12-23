import { useQuery } from '@tanstack/react-query'

import { EmptyState } from '@/client/components/EmptyState'
import { RequestRow } from '@/client/components/RequestRow'
import { mergeRequests } from '@/client/lib/liveRequests'
import { liveRequestsQueryOptions, requestsQueryOptions } from '@/client/queries/requests'

export function RequestList({ source }: { source: string | undefined }) {
  const history = useQuery(requestsQueryOptions({ source }))
  const { data: live } = useQuery(liveRequestsQueryOptions())

  if (history.isError) {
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

  const requests = mergeRequests({ history: history.data, live, source })

  if (requests.length === 0) {
    return history.isPending ? null : <EmptyState source={source} />
  }

  return (
    <ul className="overflow-hidden rounded border border-border">
      {requests.map((view) => (
        <RequestRow key={view.id} view={view} />
      ))}
    </ul>
  )
}
