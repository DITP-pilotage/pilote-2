import { type ConfianceSituation, type SituationCounts } from '@pilote/kpilote-shared/situation'
import { StackedBar } from '@pilote/kpilote-ui/StackedBar'

import {
  couleurIndice,
  NIVEAUX_CONFIANCE,
} from '@/components/commentaires/niveauConfianceAffichage'
import { ConfianceToggle } from '@/components/coup-oeil/ConfianceToggle'
import { CATEGORIES_CONFIANCE } from '@/components/widgets/carteConfiance'

export function ConfianceRepartition({
  counts,
  selected,
  onToggle,
}: {
  counts: SituationCounts
  selected: ReadonlyArray<ConfianceSituation>
  onToggle: (confiance: ConfianceSituation) => void
}) {
  // La barre suit la répartition affichée ; « Non renseigné » reste la piste grise.
  const segments = NIVEAUX_CONFIANCE.map(({ indice }) => ({
    key: indice,
    value: counts.confiances[indice],
    className: couleurIndice(indice).barre,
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
