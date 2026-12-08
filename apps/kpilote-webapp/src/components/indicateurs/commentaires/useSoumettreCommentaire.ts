import { type CommentaireApiModel } from '@pilote/kpilote-shared/commentaire'

import { type IndicateurIndividuCommentaireType } from '@/api/commentaires'
import { useCommentaireConfig } from '@/components/commentaires/CommentaireConfigContext'
import { type StatutDemande } from '@/components/indicateurs/commentaires/actionsEcriture'

const TYPE_COMMENTAIRE: IndicateurIndividuCommentaireType = 'DEFAUT'

// Un commentaire s'écrit en une fois : création (brouillon ou publié) ou mise à jour.
export const useSoumettreCommentaire = ({
  commentaire,
  onEnregistre,
}: {
  /** Brouillon ou commentaire publié à mettre à jour ; null pour en créer un. */
  commentaire: CommentaireApiModel | null
  onEnregistre: () => void
}): {
  soumettre: (values: { contenu: string; statut: StatutDemande }) => void
  isPending: boolean
} => {
  const config = useCommentaireConfig()
  const creer = config.useCreerCommentaire(TYPE_COMMENTAIRE)
  const modifier = config.useModifierCommentaire(TYPE_COMMENTAIRE)

  const soumettre = ({ contenu, statut }: { contenu: string; statut: StatutDemande }): void => {
    if (!commentaire) {
      creer.mutate(
        { type: TYPE_COMMENTAIRE, contenu, statut: statut ?? 'BROUILLON' },
        { onSuccess: onEnregistre },
      )
      return
    }
    modifier.mutate(
      { commentaireId: commentaire.id, body: statut ? { contenu, statut } : { contenu } },
      { onSuccess: onEnregistre },
    )
  }

  return { soumettre, isPending: creer.isPending || modifier.isPending }
}
