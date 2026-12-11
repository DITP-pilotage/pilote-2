import { type ConfianceSituation, type SituationCounts } from '@pilote/kpilote-shared/situation'
import { StackedBar } from '@pilote/kpilote-ui/StackedBar'

import { couleurIndice } from '@/components/commentaires/niveauConfianceAffichage'
import { ConfianceToggle } from '@/components/coup-oeil/ConfianceToggle'
import { CATEGORIES_CONFIANCE, NON_RENSEIGNE } from '@/components/widgets/carteConfiance'

export function ConfianceRepartition({
  counts,
  selected,
  onToggle,
}: {
  counts: SituationCounts
  selected: ReadonlyArray<ConfianceSituation>
  onToggle: (confiance: ConfianceSituation) => void
}) {
  // Même aplat que la carte des niveaux de confiance, « Non renseigné » compris.
  const segments = CATEGORIES_CONFIANCE.map((categorie) => ({
    key: categorie,
    value: counts.confiances[categorie],
    className:
      categorie === NON_RENSEIGNE ? 'bg-confiance-non-renseigne' : couleurIndice(categorie).barre,
  }))
  const total = CATEGORIES_CONFIANCE.reduce(
    (sum, categorie) => sum + counts.confiances[categorie],
    0,
  )
  return (
    <div className="flex flex-col gap-3 rounded-md border border-border bg-surface p-4">
      <h3 className="text-sm font-bold">Indice de confiance</h3>
      <StackedBar segments={segments} total={total} />
      <div className="flex flex-wrap gap-1.5">
        {CATEGORIES_CONFIANCE.map((categorie) => (
          <ConfianceToggle
            key={categorie}
            categorie={categorie}
            count={counts.confiances[categorie]}
            isSelected={selected.includes(categorie)}
            onToggle={() => onToggle(categorie)}
          />
        ))}
      </div>
    </div>
  )
}
