import { type IndividuApiModel } from '@pilote/kpilote-shared/individu'
import { type ValeursRemarquablesContributionApiModel } from '@pilote/kpilote-shared/valeurAvancement'
import { keyBy } from 'es-toolkit'

import { positionOnAxis } from '@/components/indicateurs/axisPosition'

export type RepartitionLigne = {
  individuId: string
  nom: string
  valeur: number
  /** Position du point sur l'axe : 0 au minimum observé, 1 au maximum observé. */
  position: number
}

/** Axe commun à toutes les lignes : les valeurs extrêmes observées et le repère de la médiane. */
export type RepartitionAxe = {
  min: number
  max: number
  /** Absente quand l'API ne renvoie pas de médiane. */
  mediane: { valeur: number; position: number } | null
}

export type Repartition = {
  lignes: ReadonlyArray<RepartitionLigne>
  /** Null sans valeur : pas d'axe à tracer. */
  axe: RepartitionAxe | null
}

export const REPARTITION_TRIS = ['valeur-desc', 'valeur-asc', 'nom'] as const
export type RepartitionTri = (typeof REPARTITION_TRIS)[number]

type LigneTriable = Pick<RepartitionLigne, 'nom' | 'valeur'>

const compareNom = (a: LigneTriable, b: LigneTriable): number => a.nom.localeCompare(b.nom, 'fr')

// À valeur égale, l'ordre alphabétique départage. Le nom se compare en français :
// « Île-de-France » se range parmi les I, pas après les Z.
const COMPARATOR_BY_TRI: Record<RepartitionTri, (a: LigneTriable, b: LigneTriable) => number> = {
  'valeur-desc': (a, b) => b.valeur - a.valeur || compareNom(a, b),
  'valeur-asc': (a, b) => a.valeur - b.valeur || compareNom(a, b),
  nom: compareNom,
}

// L'en-tête « Valeur » inverse l'ordre des valeurs ; depuis le tri par nom, il
// revient à l'ordre décroissant.
export const nextTriValeur = (tri: RepartitionTri): RepartitionTri =>
  tri === 'valeur-desc' ? 'valeur-asc' : 'valeur-desc'

export const buildRepartition = ({
  individus,
  contributions,
  mediane,
  tri,
}: {
  individus: ReadonlyArray<IndividuApiModel>
  contributions: ReadonlyArray<ValeursRemarquablesContributionApiModel>
  /** Médiane observée du référentiel ; null quand l'API n'en renvoie pas. */
  mediane: number | null
  tri: RepartitionTri
}): Repartition => {
  const individuById = keyBy(individus, (individu) => individu.id)
  const lignes = contributions.flatMap((contribution) => {
    const individu = individuById[contribution.individu]
    if (!individu) return []
    return [{ individuId: individu.id, nom: individu.nom, valeur: contribution.valeur }]
  })
  if (lignes.length === 0) return { lignes: [], axe: null }

  // Pas de Math.min(...valeurs) : un référentiel de communes dépasse la taille d'appel de la pile.
  const min = lignes.reduce((plusPetite, ligne) => Math.min(plusPetite, ligne.valeur), Infinity)
  const max = lignes.reduce((plusGrande, ligne) => Math.max(plusGrande, ligne.valeur), -Infinity)

  return {
    lignes: lignes.toSorted(COMPARATOR_BY_TRI[tri]).map((ligne) => ({
      ...ligne,
      position: positionOnAxis({ valeur: ligne.valeur, min, max }),
    })),
    axe: {
      min,
      max,
      mediane:
        mediane === null
          ? null
          : { valeur: mediane, position: positionOnAxis({ valeur: mediane, min, max }) },
    },
  }
}
