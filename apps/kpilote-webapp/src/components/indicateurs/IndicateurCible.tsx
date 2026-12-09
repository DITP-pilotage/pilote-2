import { type UniteIndicateurApiModel } from '@pilote/kpilote-shared/indicateur'

import { type Cible } from '@/components/indicateurs/cible'
import { IndicateurCibleNonRenseignee } from '@/components/indicateurs/IndicateurCibleNonRenseignee'
import { IndicateurCibleTauxCalcule } from '@/components/indicateurs/IndicateurCibleTauxCalcule'
import { IndicateurCibleTauxNonCalculable } from '@/components/indicateurs/IndicateurCibleTauxNonCalculable'

// Bloc commun à la carte et à la fiche. Il garde sa place et sa forme dans tous ses
// états, pour que les blocs qui suivent restent alignés d'une carte à l'autre.
// « Pas de cible attendue » et « Cible attendue non renseignée » se distingueront
// avec PIL-2071.
export function IndicateurCible({
  cible,
  unite,
  compact = false,
}: {
  cible: Cible | null
  unite: UniteIndicateurApiModel | null
  // Sur une carte : la barre se rapproche de son libellé, et la ligne de l'objectif
  // garde sa hauteur même vide pour que les cartes voisines restent alignées.
  compact?: boolean
}) {
  if (cible === null) return <IndicateurCibleNonRenseignee compact={compact} />
  if (cible.tauxProgression === null) {
    return <IndicateurCibleTauxNonCalculable cible={cible} unite={unite} compact={compact} />
  }
  return (
    <IndicateurCibleTauxCalcule
      cible={cible}
      taux={cible.tauxProgression}
      unite={unite}
      compact={compact}
    />
  )
}
