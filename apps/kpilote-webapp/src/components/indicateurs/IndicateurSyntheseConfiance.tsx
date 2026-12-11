import { useSuspenseQuery } from '@tanstack/react-query'
import { Pencil } from 'lucide-react'
import { Suspense } from 'react'

import { useCommentaireConfig } from '@/components/commentaires/CommentaireConfigContext'
import { CategorieConfiancePill } from '@/components/indicateurs/CategorieConfiancePill'
import { LatestCommentaireConfiance } from '@/components/indicateurs/commentaires/LatestCommentaireConfiance'
import { LatestNiveauConfiancePill } from '@/components/indicateurs/commentaires/LatestNiveauConfiancePill'
import { useOpenNiveauConfianceModal } from '@/components/indicateurs/commentaires/NiveauConfianceModalProvider'
import { useAddNiveauConfiance } from '@/components/indicateurs/commentaires/useAddNiveauConfiance'
import { useCanEditCommentaire } from '@/components/indicateurs/commentaires/useCanEditCommentaire'
import { useFocusCommentaire } from '@/components/indicateurs/commentaires/CommentaireFocusProvider'
import { SyntheseLabel } from '@/components/indicateurs/SyntheseLabel'
import { NON_RENSEIGNE } from '@/components/widgets/carteConfiance'
import { Button } from '@pilote/kpilote-ui/Button'

// Partie qualitative de la synthèse : le dernier niveau de confiance publié pour
// l'individu observé, sa justification, et l'accès à l'écriture.
export function IndicateurSyntheseConfiance() {
  const config = useCommentaireConfig()
  const canWrite = config.useCanWrite()
  const { data: publies } = useSuspenseQuery(config.commentairesPubliesQueryOptions('CONFIANCE'))
  // Un brouillon en cours change ce que fait le bouton : il le reprend, et le dit.
  const { data: brouillon } = useSuspenseQuery(config.brouillonQueryOptions('CONFIANCE'))
  const addNiveauConfiance = useAddNiveauConfiance()
  const openNiveauConfianceModal = useOpenNiveauConfianceModal()
  const focusCommentaire = useFocusCommentaire()
  // L'API renvoie les commentaires du plus récent au plus ancien.
  const latest = publies[0] ?? null
  const canEdit = useCanEditCommentaire(latest)

  return (
    <div className="flex h-full flex-col">
      {/* Hauteur du bouton de modification : le bloc garde son rythme sans lui. */}
      <div className="flex min-h-8 flex-wrap items-center gap-x-3 gap-y-1">
        <SyntheseLabel details={[]}>Niveau de confiance</SyntheseLabel>
        {latest ? (
          // Un niveau tout juste publié charge son indice sans suspendre le bloc.
          <Suspense fallback={null}>
            <LatestNiveauConfiancePill commentaireId={latest.id} />
          </Suspense>
        ) : (
          <CategorieConfiancePill categorie={NON_RENSEIGNE} />
        )}
        {latest && canEdit ? (
          <Button
            variant="tertiary"
            type="button"
            aria-label="Modifier le niveau de confiance"
            onClick={() => openNiveauConfianceModal(latest)}
            className="-mr-3 ml-auto"
          >
            <Pencil />
          </Button>
        ) : null}
      </div>

      {latest ? (
        <LatestCommentaireConfiance commentaire={latest} />
      ) : (
        <p className="mt-2 text-sm text-text-subtle">
          Aucun niveau de confiance publié pour cet individu.
        </p>
      )}

      <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-4">
        {latest?.contenu ? (
          // Un bouton et non une ancre : il ouvre le commentaire dans l'historique et
          // l'entoure, en plus d'y faire défiler la page.
          <button
            type="button"
            onClick={() => focusCommentaire(latest.id)}
            className="text-ui font-medium text-primary underline"
          >
            Voir le commentaire au complet
          </button>
        ) : null}
        {canWrite ? (
          <Button
            variant="secondary"
            type="button"
            onClick={addNiveauConfiance}
            className="ml-auto"
          >
            <Pencil />
            {brouillon ? 'Reprendre le brouillon' : 'Ajouter un niveau de confiance'}
          </Button>
        ) : null}
      </div>
    </div>
  )
}
