import type { CapturedRequestView } from '@/shared/capturedRequest'

export type ActionFilter = { category: string; action: string }

/** Intervalle de réception, en ISO : début compris, fin exclue. */
export type TimeRange = { from: string; to: string }

export type RequestFilters = {
  source: string | undefined
  action: ActionFilter | null
  range: TimeRange | null
}

const hasAction = ({
  view,
  action,
}: {
  view: CapturedRequestView
  action: ActionFilter
}): boolean => {
  if (view.decoded.kind !== 'matomo-event') return false
  return view.decoded.category === action.category && view.decoded.action === action.action
}

const isInRange = ({ view, range }: { view: CapturedRequestView; range: TimeRange }): boolean =>
  view.receivedAt >= range.from && view.receivedAt < range.to

/**
 * Les mêmes filtres que ceux appliqués en base à l'historique, rejoués sur une requête reçue
 * en direct : elle ne doit entrer dans la liste que si la base l'aurait rendue.
 */
export const matchesFilters = ({
  view,
  filters,
}: {
  view: CapturedRequestView
  filters: RequestFilters
}): boolean => {
  if (filters.source !== undefined && view.source !== filters.source) return false
  if (filters.action !== null && !hasAction({ view, action: filters.action })) return false
  if (filters.range !== null && !isInRange({ view, range: filters.range })) return false
  return true
}
