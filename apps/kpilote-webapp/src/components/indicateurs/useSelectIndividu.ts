import { analyticsEvents } from '@pilote/kpilote-shared/analytics/events'
import { useNavigate } from '@tanstack/react-router'
import { startTransition } from 'react'

import { analytics } from '@/analytics/tracker'

// Sélectionne un individu sur la fiche indicateur, depuis une carte ou une liste.
export const useSelectIndividu = ({
  referentielId,
  source,
}: {
  referentielId: string
  source: 'map' | 'list'
}): ((individuId: string) => void) => {
  const navigate = useNavigate()
  return (individuId: string): void => {
    analytics.trackEvent(
      analyticsEvents.indicateur.individuChange({ referentiel_id: referentielId, source }),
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
