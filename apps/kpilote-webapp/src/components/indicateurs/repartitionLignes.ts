import { type IndividuApiModel } from '@pilote/kpilote-shared/individu'
import { type ValeursRemarquablesContributionApiModel } from '@pilote/kpilote-shared/valeurAvancement'
import { keyBy } from 'es-toolkit'

export type RepartitionLigne = {
  individuId: string
  nom: string
  valeur: number
  /** Longueur de la barre, entre 0 et 1, rapportée à la plus grande valeur. */
  ratio: number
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

// Les barres partent de zéro : une valeur négative n'en a pas, et sans valeur
// positive aucune barre ne se dessine.
const ratioOf = ({ valeur, max }: { valeur: number; max: number }): number =>
  max > 0 ? Math.max(0, valeur) / max : 0

export const buildRepartitionLignes = ({
  individus,
  contributions,
  tri,
}: {
  individus: ReadonlyArray<IndividuApiModel>
  contributions: ReadonlyArray<ValeursRemarquablesContributionApiModel>
  tri: RepartitionTri
}): ReadonlyArray<RepartitionLigne> => {
  const individuById = keyBy(individus, (individu) => individu.id)
  const lignes = contributions.flatMap((contribution) => {
    const individu = individuById[contribution.individu]
    if (!individu) return []
    return [{ individuId: individu.id, nom: individu.nom, valeur: contribution.valeur }]
  })
  // Pas de Math.max(...valeurs) : un référentiel de communes dépasse la taille d'appel de la pile.
  const max = lignes.reduce((plusGrande, ligne) => Math.max(plusGrande, ligne.valeur), 0)

  return lignes.toSorted(COMPARATOR_BY_TRI[tri]).map((ligne) => ({
    ...ligne,
    ratio: ratioOf({ valeur: ligne.valeur, max }),
  }))
}
