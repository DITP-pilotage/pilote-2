import { useSuspenseQuery } from '@tanstack/react-query'

import { useCommentaireConfig } from '@/components/commentaires/CommentaireConfigContext'
import { useOpenNiveauConfianceModal } from '@/components/indicateurs/commentaires/NiveauConfianceModalProvider'

// Ajouter un niveau de confiance : un brouillon en cours se reprend, on n'en ouvre pas un second que
// l'API refuserait.
export const useAddNiveauConfiance = (): (() => void) => {
  const open = useOpenNiveauConfianceModal()
  const { data: brouillon } = useSuspenseQuery(
    useCommentaireConfig().brouillonQueryOptions('CONFIANCE'),
  )
  return () => open(brouillon ?? null)
}
