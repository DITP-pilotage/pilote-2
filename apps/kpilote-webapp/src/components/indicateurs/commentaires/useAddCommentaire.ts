import { useSuspenseQuery } from '@tanstack/react-query'

import { useCommentaireConfig } from '@/components/commentaires/CommentaireConfigContext'
import { useOpenCommentaireModal } from '@/components/indicateurs/commentaires/CommentaireModalProvider'

// Ajouter un commentaire : un brouillon en cours se reprend, on n'en ouvre pas un second que
// l'API refuserait.
export const useAddCommentaire = (): (() => void) => {
  const open = useOpenCommentaireModal()
  const { data: brouillon } = useSuspenseQuery(
    useCommentaireConfig().brouillonQueryOptions('DEFAUT'),
  )
  return () => open(brouillon ?? null)
}
