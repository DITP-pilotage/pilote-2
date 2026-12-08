import { type CommentaireApiModel } from '@pilote/kpilote-shared/commentaire'
import { useSuspenseQueries } from '@tanstack/react-query'

import { typeAvecNiveauConfiance } from '@/api/commentaires'
import { useCommentaireConfig } from '@/components/commentaires/CommentaireConfigContext'
import { useOuvrirModaleEcriture } from '@/components/indicateurs/commentaires/ModalesEcritureProvider'

// Les trois écritures de la fiche. Un brouillon en cours se reprend : on n'en ouvre pas
// un second du même type, que l'API refuserait.
export const useEcritures = (): {
  ouvrirNiveau: () => void
  ouvrirCommentaire: () => void
  modifier: (commentaire: CommentaireApiModel) => void
} => {
  const config = useCommentaireConfig()
  const ouvrir = useOuvrirModaleEcriture()
  const [{ data: brouillonConfiance }, { data: brouillonCommentaire }] = useSuspenseQueries({
    queries: [config.brouillonQueryOptions('CONFIANCE'), config.brouillonQueryOptions('DEFAUT')],
  })

  return {
    ouvrirNiveau: () => ouvrir({ kind: 'niveau', commentaire: brouillonConfiance ?? null }),
    ouvrirCommentaire: () =>
      ouvrir({ kind: 'commentaire', commentaire: brouillonCommentaire ?? null }),
    modifier: (commentaire) =>
      ouvrir({
        kind: typeAvecNiveauConfiance(commentaire.type) ? 'niveau' : 'commentaire',
        commentaire,
      }),
  }
}
