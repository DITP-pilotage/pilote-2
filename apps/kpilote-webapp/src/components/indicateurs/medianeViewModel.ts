import { type ValeursRemarquablesContributionApiModel } from '@pilote/kpilote-shared/valeurAvancement'

import { positionOnAxis } from '@/components/indicateurs/axisPosition'

/** La valeur de l'individu observé, située entre le minimum et le maximum de ses pairs. */
export type MedianeViewModel = {
  min: number
  max: number
  /** Absente quand l'API ne renvoie pas de médiane. */
  mediane: { valeur: number; position: number } | null
  /** Position du point de l'individu : 0 au minimum, 1 au maximum. */
  position: number
}

// Une comparaison demande au moins deux valeurs.
const MIN_VALEURS_COUNT = 2

// Null quand la comparaison est indisponible : moins de deux individus ont une valeur
// (un référentiel d'un seul individu, ou une modalité observée chez un seul), ou
// l'individu observé n'en a pas et n'a donc pas de point à placer.
export const buildMedianeViewModel = ({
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
}): MedianeViewModel | null => {
  if (contributions.length < MIN_VALEURS_COUNT) return null
  if (min === null || max === null) return null
  const contribution = contributions.find((candidate) => candidate.individu === individuId)
  if (!contribution) return null

  return {
    min,
    max,
    mediane:
      mediane === null
        ? null
        : { valeur: mediane, position: positionOnAxis({ valeur: mediane, min, max }) },
    position: positionOnAxis({ valeur: contribution.valeur, min, max }),
  }
}
