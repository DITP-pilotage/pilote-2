import { type CommentaireApiModel } from '@pilote/kpilote-shared/commentaire'
import { orderBy } from 'es-toolkit'

import { type IndicateurIndividuCommentaireType } from '@/api/commentaires'

export const FILTRE_TOUS = 'TOUS'
export type FiltreFil = typeof FILTRE_TOUS | IndicateurIndividuCommentaireType

export const FILTRES_FIL: ReadonlyArray<{ value: FiltreFil; label: string }> = [
  { value: FILTRE_TOUS, label: 'Tous' },
  { value: 'CONFIANCE', label: 'Niveau de confiance' },
  { value: 'DEFAUT', label: 'Commentaire' },
]

// Un seul fil pour les deux types, du plus récent au plus ancien. uuidv7 : l'id le
// plus grand est le plus récent, comme l'ordre que l'API renvoie pour chaque type.
export const buildFilCommentaires = ({
  publies,
  filtre,
}: {
  publies: ReadonlyArray<CommentaireApiModel>
  filtre: FiltreFil
}): ReadonlyArray<CommentaireApiModel> => {
  const retenus =
    filtre === FILTRE_TOUS ? publies : publies.filter((commentaire) => commentaire.type === filtre)
  return orderBy(retenus, ['id'], ['desc'])
}
