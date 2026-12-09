import { useSuspenseQuery } from '@tanstack/react-query'

import { useCommentaireConfig } from '@/components/commentaires/CommentaireConfigContext'
import { CategorieConfiancePill } from '@/components/indicateurs/CategorieConfiancePill'
import { NON_RENSEIGNE } from '@/components/widgets/carteConfiance'

// Le niveau porté par le dernier commentaire publié. S'il n'en porte pas, l'individu
// est « Non renseigné » : comme sur la carte, on ne remonte pas à un niveau plus ancien.
export function LatestNiveauConfiancePill({ commentaireId }: { commentaireId: string }) {
  const { niveauPourCommentaireQueryOptions } = useCommentaireConfig()
  const { data: niveau } = useSuspenseQuery(niveauPourCommentaireQueryOptions(commentaireId))
  return <CategorieConfiancePill categorie={niveau?.indice ?? NON_RENSEIGNE} />
}
