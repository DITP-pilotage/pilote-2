import { type ValeursRemarquablesContributionApiModel } from '@pilote/kpilote-shared/valeurAvancement'

import { positionOf } from '@/components/indicateurs/axePosition'

/** La valeur de l'individu observé, située entre le minimum et le maximum de ses pairs. */
export type Reglette = {
  min: number
  max: number
  /** Absente quand l'API ne renvoie pas de médiane. */
  mediane: { valeur: number; position: number } | null
  /** Position du point de l'individu : 0 au minimum, 1 au maximum. */
  position: number
}

// Une comparaison demande au moins deux valeurs.
const NOMBRE_MIN_VALEURS = 2

// Null quand la comparaison est indisponible : moins de deux individus ont une valeur
// (un référentiel d'un seul individu, ou une modalité observée chez un seul), ou
// l'individu observé n'en a pas et n'a donc pas de point à placer.
export const buildReglette = ({
  contributions,
  min,
  max,
  mediane,
  individuId,
}: {
  contributions: ReadonlyArray<ValeursRemarquablesContributionApiModel>
  min: number | null
  max: number | null
  mediane: number | null
  individuId: string
}): Reglette | null => {
  if (contributions.length < NOMBRE_MIN_VALEURS) return null
  if (min === null || max === null) return null
  const contribution = contributions.find((candidate) => candidate.individu === individuId)
  if (!contribution) return null

  return {
    min,
    max,
    mediane:
      mediane === null
        ? null
        : { valeur: mediane, position: positionOf({ valeur: mediane, min, max }) },
    position: positionOf({ valeur: contribution.valeur, min, max }),
  }
}
