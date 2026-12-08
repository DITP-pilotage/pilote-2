import { type CommentaireApiModel } from '@pilote/kpilote-shared/commentaire'

import { auth } from '@/auth'
import { useCommentaireConfig } from '@/components/commentaires/CommentaireConfigContext'

// L'édition est réservée à l'auteur, qui doit aussi avoir le droit d'écriture.
export const usePeutModifierCommentaire = (commentaire: CommentaireApiModel | null): boolean => {
  const canWrite = useCommentaireConfig().useCanWrite()
  if (!commentaire) return false
  return canWrite && commentaire.auteurCreation.id === auth.user?.userId
}
