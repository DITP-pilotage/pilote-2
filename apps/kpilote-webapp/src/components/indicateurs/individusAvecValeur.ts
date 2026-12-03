import { pluralize } from '@pilote/kpilote-shared/texte'
import { type ValeursRemarquablesListApiModel } from '@pilote/kpilote-shared/valeurAvancement'

// Les individus répartis sont ceux qui ont au moins une valeur : l'API ne renvoie
// de contribution que pour eux.
export const countIndividusAvecValeur = ({
  remarquables,
  referentielId,
}: {
  remarquables: ValeursRemarquablesListApiModel
  referentielId: string
}): number =>
  remarquables.items.find((item) => item.referentiel === referentielId)?.contributions.length ?? 0

export const formatNombreIndividus = (count: number): string =>
  `${count} ${pluralize({ count, singular: 'individu', plural: 'individus' })}`
