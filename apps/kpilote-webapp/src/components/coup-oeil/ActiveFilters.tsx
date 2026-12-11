import { type ConfianceSituation, type SituationFilters } from '@pilote/kpilote-shared/situation'
import { X } from 'lucide-react'

import { labelOfCategorie } from '@/components/widgets/carteConfiance'

// Rappel des filtres actifs : chacun se retire seul, « Tout effacer » les retire tous.
export function ActiveFilters({
  filters,
  onRemoveConfiance,
  onClear,
}: {
  filters: SituationFilters
  onRemoveConfiance: (confiance: ConfianceSituation) => void
  onClear: () => void
}) {
  return (
    <div className="flex flex-wrap items-center gap-2 text-sm">
      <span>Filtré sur :</span>
      {filters.confiances.map((confiance) => (
        <button
          key={confiance}
          type="button"
          onClick={() => onRemoveConfiance(confiance)}
          aria-label={`Retirer le filtre ${labelOfCategorie(confiance)}`}
          className="inline-flex cursor-pointer items-center gap-1.5 rounded-full bg-primary-tinted px-3 py-1 font-medium text-primary hover:underline"
        >
          {labelOfCategorie(confiance)}
          <X className="size-3.5" aria-hidden />
        </button>
      ))}
      <button type="button" onClick={onClear} className="cursor-pointer text-primary underline">
        Tout effacer
      </button>
    </div>
  )
}
