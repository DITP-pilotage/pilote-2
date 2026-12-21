import { matchesFilters, type RequestFilters } from '@/client/lib/requestFilters'
import type { CapturedRequestView } from '@/shared/capturedRequest'
import { MAX_LIVE_ROWS } from '@/shared/limits'

/** Range une requête reçue par le flux dans le tampon des requêtes en direct, toutes sources. */
export const appendLiveRequest = ({
  live,
  incoming,
}: {
  live: CapturedRequestView[]
  incoming: CapturedRequestView
}): CapturedRequestView[] => {
  if (live.some((view) => view.id === incoming.id)) return live
  return [incoming, ...live].slice(0, MAX_LIVE_ROWS)
}

// Les identifiants sont des entiers croissants gardés en chaîne : le plus long est le plus
// grand, et à longueur égale l'ordre des chiffres est celui des nombres.
const compareNewestFirst = (left: CapturedRequestView, right: CapturedRequestView): number => {
  if (left.id.length !== right.id.length) return right.id.length - left.id.length
  return right.id.localeCompare(left.id)
}

/**
 * Liste à afficher : l'historique lu en base, complété par les requêtes reçues en direct qu'il
 * ne contient pas. Une lecture de l'historique partie avant l'arrivée d'une requête ne peut
 * donc pas la faire disparaître, et une requête présente des deux côtés n'apparaît qu'une fois.
 */
export const mergeRequests = ({
  history,
  live,
  filters,
}: {
  history: CapturedRequestView[] | undefined
  live: CapturedRequestView[]
  filters: RequestFilters
}): CapturedRequestView[] => {
  const loaded = history ?? []
  const loadedIds = new Set(loaded.map((view) => view.id))
  const missing = live
    .filter((view) => matchesFilters({ view, filters }))
    .filter((view) => !loadedIds.has(view.id))

  return [...missing, ...loaded].toSorted(compareNewestFirst).slice(0, MAX_LIVE_ROWS)
}

/** Vider une source en base retire aussi ses requêtes du tampon, sinon elles reviendraient. */
export const removeLiveRequests = ({
  live,
  source,
}: {
  live: CapturedRequestView[]
  source: string | undefined
}): CapturedRequestView[] =>
  source === undefined ? [] : live.filter((view) => view.source !== source)

/**
 * En pause, la liste s'arrête aux requêtes reçues avant la mise en pause : celles arrivées
 * depuis attendent la reprise, et on dit combien.
 */
export const splitAtPause = ({
  requests,
  pausedAt,
}: {
  requests: CapturedRequestView[]
  pausedAt: string | null
}): { shown: CapturedRequestView[]; pendingCount: number } => {
  if (pausedAt === null) return { shown: requests, pendingCount: 0 }

  const shown = requests.filter((view) => view.receivedAt <= pausedAt)
  return { shown, pendingCount: requests.length - shown.length }
}
