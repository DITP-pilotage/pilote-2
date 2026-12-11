import {
  type AlerteIndicateur,
  type ConfianceSituation,
  type SituationFilters,
} from '@pilote/kpilote-shared/situation'

import { ActiveFilterTag } from '@/components/coup-oeil/ActiveFilterTag'
import { ALERTE_AFFICHAGE } from '@/components/coup-oeil/alerteAffichage'
import { labelOfCategorie } from '@/components/widgets/carteConfiance'

// Rappel des filtres actifs : chacun se retire seul, « Tout effacer » les retire tous.
export function ActiveFilters({
  filters,
  onRemoveConfiance,
  onRemoveAlerte,
  onClear,
}: {
  filters: SituationFilters
  onRemoveConfiance: (confiance: ConfianceSituation) => void
  onRemoveAlerte: (alerte: AlerteIndicateur) => void
  onClear: () => void
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span>Filtré sur :</span>
      {filters.alertes.map((alerte) => (
        <ActiveFilterTag
          key={alerte}
          label={ALERTE_AFFICHAGE[alerte].filterLabel}
          onRemove={() => onRemoveAlerte(alerte)}
        />
      ))}
      {filters.confiances.map((confiance) => (
        <ActiveFilterTag
          key={confiance}
          label={labelOfCategorie(confiance)}
          onRemove={() => onRemoveConfiance(confiance)}
        />
      ))}
      <button type="button" onClick={onClear} className="cursor-pointer text-primary underline">
        Tout effacer
      </button>
    </div>
  )
}
