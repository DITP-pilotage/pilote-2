import { type IndividuApiModel } from '@pilote/kpilote-shared/individu'
import { type ValeursRemarquablesContributionApiModel } from '@pilote/kpilote-shared/valeurAvancement'
import { keyBy, orderBy } from 'es-toolkit'

export type RepartitionLigne = {
  individuId: string
  nom: string
  valeur: number
  /** Longueur de la barre, entre 0 et 1, rapportée à la plus grande valeur. */
  ratio: number
}

// Les barres partent de zéro : une valeur négative n'en a pas, et sans valeur
// positive aucune barre ne se dessine.
const ratioOf = ({ valeur, max }: { valeur: number; max: number }): number =>
  max > 0 ? Math.max(0, valeur) / max : 0

export const buildRepartitionLignes = ({
  individus,
  contributions,
}: {
  individus: ReadonlyArray<IndividuApiModel>
  contributions: ReadonlyArray<ValeursRemarquablesContributionApiModel>
}): ReadonlyArray<RepartitionLigne> => {
  const individuById = keyBy(individus, (individu) => individu.id)
  const lignes = contributions.flatMap((contribution) => {
    const individu = individuById[contribution.individu]
    if (!individu) return []
    return [{ individuId: individu.id, nom: individu.nom, valeur: contribution.valeur }]
  })
  // Pas de Math.max(...valeurs) : un référentiel de communes dépasse la taille d'appel de la pile.
  const max = lignes.reduce((plusGrande, ligne) => Math.max(plusGrande, ligne.valeur), 0)

  return orderBy(lignes, ['valeur', 'nom'], ['desc', 'asc']).map((ligne) => ({
    ...ligne,
    ratio: ratioOf({ valeur: ligne.valeur, max }),
  }))
}
