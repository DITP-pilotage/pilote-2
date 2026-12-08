import { type CommentaireApiModel } from '@pilote/kpilote-shared/commentaire'
import { useQuery } from '@tanstack/react-query'

import { useCommentaireConfig } from '@/components/commentaires/CommentaireConfigContext'
import { ModaleNiveauConfianceFormulaire } from '@/components/indicateurs/commentaires/ModaleNiveauConfianceFormulaire'

// Le formulaire part des valeurs existantes : pour un élément déjà écrit, il attend
// son niveau. Un nouvel élément n'en a pas, d'où une lecture conditionnelle.
export function ModaleNiveauConfiance({
  commentaire,
  individuNom,
  onClose,
}: {
  /** Brouillon ou niveau publié ; null pour en créer un. */
  commentaire: CommentaireApiModel | null
  individuNom: string
  onClose: () => void
}) {
  const { niveauPourCommentaireQueryOptions } = useCommentaireConfig()
  const { data: niveau, isPending } = useQuery({
    ...niveauPourCommentaireQueryOptions(commentaire?.id ?? ''),
    enabled: commentaire !== null,
  })
  const attendNiveau = commentaire !== null && isPending
  if (attendNiveau) return null

  return (
    <ModaleNiveauConfianceFormulaire
      commentaire={commentaire}
      niveauCourant={niveau ? { niveauConfianceId: niveau.id, indice: niveau.indice } : undefined}
      individuNom={individuNom}
      onClose={onClose}
    />
  )
}
