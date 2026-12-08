import { type CommentaireApiModel } from '@pilote/kpilote-shared/commentaire'
import { type IndiceConfiance } from '@pilote/kpilote-shared/niveauConfiance'

import { type IndicateurIndividuCommentaireType } from '@/api/commentaires'
import { useCommentaireConfig } from '@/components/commentaires/CommentaireConfigContext'
import { type StatutDemande } from '@/components/indicateurs/commentaires/actionsEcriture'
import {
  type NiveauCourant,
  planEnregistrementNiveau,
} from '@/components/indicateurs/commentaires/planEnregistrementNiveau'

const TYPE_CONFIANCE: IndicateurIndividuCommentaireType = 'CONFIANCE'

// Un niveau de confiance s'écrit en plusieurs appels (brouillon, niveau, publication),
// chacun n'ayant de sens que si le précédent a réussi : mutateAsync en séquence. Les
// erreurs sont signalées par les toasts des mutations ; le catch arrête l'enchaînement.
export const useSoumettreNiveauConfiance = ({
  commentaire,
  niveauCourant,
  onEnregistre,
}: {
  /** Brouillon ou niveau publié à mettre à jour ; null pour en créer un. */
  commentaire: CommentaireApiModel | null
  niveauCourant: NiveauCourant | undefined
  onEnregistre: () => void
}): ((values: {
  contenu: string
  indice: IndiceConfiance | undefined
  statut: StatutDemande
}) => Promise<void>) => {
  const config = useCommentaireConfig()
  const creer = config.useCreerCommentaire(TYPE_CONFIANCE)
  const modifier = config.useModifierCommentaire(TYPE_CONFIANCE)
  const { creer: creerNiveau, modifier: modifierNiveau } = config.useEnregistrerNiveauConfiance()

  return async ({ contenu, indice, statut }) => {
    const plan = planEnregistrementNiveau({
      commentaireExiste: commentaire !== null,
      niveauCourant,
      indiceChoisi: indice,
      statut,
    })
    try {
      const commentaireId =
        commentaire?.id ??
        (await creer.mutateAsync({ type: TYPE_CONFIANCE, contenu, statut: 'BROUILLON' })).id
      if (plan.niveau?.action === 'creer') {
        await creerNiveau.mutateAsync({ commentaireId, indice: plan.niveau.indice })
      }
      if (plan.niveau?.action === 'modifier') {
        await modifierNiveau.mutateAsync({
          niveauConfianceId: plan.niveau.niveauConfianceId,
          body: { indice: plan.niveau.indice },
        })
      }
      if (plan.mettreAJourCommentaire) {
        await modifier.mutateAsync({
          commentaireId,
          body: statut ? { contenu, statut } : { contenu },
        })
      }
      onEnregistre()
    } catch {
      // Déjà signalé par les toasts des mutations.
    }
  }
}
