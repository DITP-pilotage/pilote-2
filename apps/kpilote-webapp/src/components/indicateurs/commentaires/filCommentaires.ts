import { type CommentaireApiModel } from '@pilote/kpilote-shared/commentaire'
import { countBy, orderBy } from 'es-toolkit'

import { type IndicateurIndividuCommentaireType } from '@/api/commentaires'

export const FILTRE_TOUS = 'TOUS'
export type FiltreFil = typeof FILTRE_TOUS | IndicateurIndividuCommentaireType

const LIBELLE_FILTRE: Record<FiltreFil, string> = {
  TOUS: 'Tous',
  CONFIANCE: 'Niveaux de confiance',
  DEFAUT: 'Commentaires',
}

const ORDRE_FILTRES: ReadonlyArray<FiltreFil> = [FILTRE_TOUS, 'CONFIANCE', 'DEFAUT']

// Chaque filtre annonce combien d'éléments il garde : « Commentaires 3 ». Le nombre
// reste séparé du libellé : l'affichage l'écrit en gris, à côté.
export const buildFiltresFil = (
  publies: ReadonlyArray<CommentaireApiModel>,
): ReadonlyArray<{ value: FiltreFil; label: string; count: number }> => {
  const countByType = countBy(publies, (commentaire) => commentaire.type)
  return ORDRE_FILTRES.map((filtre) => ({
    value: filtre,
    label: LIBELLE_FILTRE[filtre],
    count: filtre === FILTRE_TOUS ? publies.length : (countByType[filtre] ?? 0),
  }))
}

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

// Le filtre affiché : celui choisi, sauf s'il cache le commentaire qu'un lien demande de
// montrer. On revient alors à tout le fil, plutôt que de laisser le lien sans effet.
export const filtreShowing = ({
  publies,
  filtre,
  commentaireId,
}: {
  publies: ReadonlyArray<CommentaireApiModel>
  filtre: FiltreFil
  commentaireId: string | null
}): FiltreFil => {
  if (commentaireId === null) return filtre
  const isInFil = buildFilCommentaires({ publies, filtre }).some(
    (commentaire) => commentaire.id === commentaireId,
  )
  return isInFil ? filtre : FILTRE_TOUS
}

// Un fil vide ne dit pas la même chose selon qu'un filtre l'a vidé ou non.
export const emptyTitleOfFil = ({
  publies,
  filtre,
}: {
  publies: ReadonlyArray<CommentaireApiModel>
  filtre: FiltreFil
}): string => {
  if (publies.length === 0) return 'Aucun niveau de confiance ni commentaire publié pour le moment.'
  if (filtre === 'CONFIANCE') return 'Aucun niveau de confiance publié pour le moment.'
  return 'Aucun commentaire publié pour le moment.'
}
