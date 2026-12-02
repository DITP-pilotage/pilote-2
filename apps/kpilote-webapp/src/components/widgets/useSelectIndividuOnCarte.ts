import { analyticsEvents } from '@pilote/kpilote-shared/analytics/events'
import { useNavigate } from '@tanstack/react-router'
import { startTransition } from 'react'

import { analytics } from '@/analytics/tracker'

// Un clic sur une zone sélectionne son individu sur la fiche indicateur.
export const useSelectIndividuOnCarte = ({
  referentielId,
  individuIdByJoinValue,
}: {
  referentielId: string
  individuIdByJoinValue: ReadonlyMap<string, string>
}): ((joinValue: string) => void) => {
  const navigate = useNavigate()
  return (joinValue: string): void => {
    const individuId = individuIdByJoinValue.get(joinValue)
    if (!individuId) return
    analytics.trackEvent(
      analyticsEvents.indicateur.individuChange({ referentiel_id: referentielId, source: 'map' }),
    )
    startTransition(() => {
      void navigate({
        to: '.',
        search: (prev) => ({ ...prev, individu: individuId, referentiel: referentielId }),
        resetScroll: false,
      })
    })
  }
}
