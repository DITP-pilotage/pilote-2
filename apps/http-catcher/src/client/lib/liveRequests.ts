import type { CapturedRequestView } from '@/shared/capturedRequest'
import { MAX_LIVE_ROWS } from '@/shared/limits'

// Une requête peut arriver par le flux pendant le chargement de l'historique, ou être
// rejouée à la reconnexion : on dédoublonne par identifiant.
export const mergeLiveRequest = ({
  current,
  incoming,
  source,
}: {
  current: CapturedRequestView[]
  incoming: CapturedRequestView
  source: string | undefined
}): CapturedRequestView[] => {
  const isOtherSource = source !== undefined && incoming.source !== source
  if (isOtherSource) return current
  if (current.some((view) => view.id === incoming.id)) return current

  return [incoming, ...current].slice(0, MAX_LIVE_ROWS)
}
