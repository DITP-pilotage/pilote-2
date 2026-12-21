import type { ReactNode } from 'react'

import { RequestRow } from '@/client/components/RequestRow'
import type { CapturedRequestView } from '@/shared/capturedRequest'

export function RequestRows({
  requests,
  isPending,
  emptyState,
}: {
  requests: CapturedRequestView[]
  /** L'historique n'est pas encore lu : une liste vide ne veut alors rien dire. */
  isPending: boolean
  emptyState: ReactNode
}) {
  if (requests.length === 0) return isPending ? null : emptyState

  return (
    <ul className="overflow-hidden rounded border border-border">
      {requests.map((view) => (
        <RequestRow key={view.id} view={view} />
      ))}
    </ul>
  )
}
