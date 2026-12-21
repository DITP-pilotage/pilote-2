import { useQuery } from '@tanstack/react-query'

import { EmptyState } from '@/client/components/EmptyState'
import { PausedNotice } from '@/client/components/PausedNotice'
import { RequestRows } from '@/client/components/RequestRows'
import { mergeRequests, splitAtPause } from '@/client/lib/liveRequests'
import type { RequestFilters } from '@/client/lib/requestFilters'
import { liveRequestsQueryOptions, requestsQueryOptions } from '@/client/queries/requests'

export function RequestList({
  filters,
  pausedAt,
  onResume,
}: {
  filters: RequestFilters
  /** Horodatage ISO de la mise en pause du direct, `null` hors pause. */
  pausedAt: string | null
  onResume: () => void
}) {
  const history = useQuery(requestsQueryOptions(filters))
  const { data: live } = useQuery(liveRequestsQueryOptions())

  if (history.isError) {
    return (
      <div role="alert" className="rounded border border-error bg-surface p-6 text-sm">
        <p className="font-bold text-error">La base du catcher ne répond pas.</p>
        <p className="mt-2 text-text-muted">
          Lancez <code className="font-mono text-text">docker compose up -d</code> dans{' '}
          <code className="font-mono text-text">apps/http-catcher</code>, puis rechargez la page.
        </p>
      </div>
    )
  }

  const requests = mergeRequests({ history: history.data, live, filters })
  const { shown, pendingCount } = splitAtPause({ requests, pausedAt })
  const hasFilter = filters.action !== null || filters.range !== null

  return (
    <>
      {pausedAt === null ? null : <PausedNotice pendingCount={pendingCount} onResume={onResume} />}
      <RequestRows
        requests={shown}
        isPending={history.isPending}
        emptyState={<EmptyState source={filters.source} hasFilter={hasFilter} />}
      />
    </>
  )
}
