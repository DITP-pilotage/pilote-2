import { useSuspenseQuery } from '@tanstack/react-query'
import { Pencil } from 'lucide-react'
import { Suspense } from 'react'

import { useCommentaireConfig } from '@/components/commentaires/CommentaireConfigContext'
import { CategorieConfiancePill } from '@/components/indicateurs/CategorieConfiancePill'
import { DernierCommentaireConfiance } from '@/components/indicateurs/commentaires/DernierCommentaireConfiance'
import { DernierNiveauPill } from '@/components/indicateurs/commentaires/DernierNiveauPill'
import { useEcritures } from '@/components/indicateurs/commentaires/useEcritures'
import { usePeutModifierCommentaire } from '@/components/indicateurs/commentaires/usePeutModifierCommentaire'
import { INDICATEUR_SECTION_IDS } from '@/components/indicateurs/indicateurSections'
import { SyntheseLabel } from '@/components/indicateurs/SyntheseLabel'
import { NON_RENSEIGNE } from '@/components/widgets/carteConfiance'
import { Button } from '@pilote/kpilote-ui/Button'

// Partie qualitative de la synthèse : le dernier niveau de confiance publié pour
// l'individu observé, sa justification, et l'accès à l'écriture.
export function IndicateurSyntheseConfiance() {
  const config = useCommentaireConfig()
  const canWrite = config.useCanWrite()
  const { data: publies } = useSuspenseQuery(config.commentairesPubliesQueryOptions('CONFIANCE'))
  const { ouvrirNiveau, modifier } = useEcritures()
  // L'API renvoie les commentaires du plus récent au plus ancien.
  const dernier = publies[0] ?? null
  const peutModifier = usePeutModifierCommentaire(dernier)

  return (
    <div className="flex h-full flex-col">
      {/* Hauteur du bouton de modification : le bloc garde son rythme sans lui. */}
      <div className="flex min-h-8 flex-wrap items-center gap-x-3 gap-y-1">
        <SyntheseLabel details={[]}>Niveau de confiance</SyntheseLabel>
        {dernier ? (
          // Un niveau tout juste publié charge son indice sans suspendre le bloc.
          <Suspense fallback={null}>
            <DernierNiveauPill commentaireId={dernier.id} />
          </Suspense>
        ) : (
          <CategorieConfiancePill categorie={NON_RENSEIGNE} />
        )}
        {dernier && peutModifier ? (
          <Button
            variant="tertiary"
            type="button"
            aria-label="Modifier le niveau de confiance"
            onClick={() => modifier(dernier)}
            className="-mr-3 ml-auto"
          >
            <Pencil />
          </Button>
        ) : null}
      </div>

      {dernier ? (
        <DernierCommentaireConfiance commentaire={dernier} />
      ) : (
        <p className="mt-2 text-sm text-text-subtle">
          Aucun niveau de confiance publié pour cet individu.
        </p>
      )}

      <div className="mt-auto flex flex-wrap items-center justify-between gap-3 pt-4">
        {dernier?.contenu ? (
          <a
            href={`#${INDICATEUR_SECTION_IDS.commentaires}`}
            className="text-ui font-medium text-primary underline"
          >
            Voir le commentaire au complet
          </a>
        ) : null}
        {canWrite ? (
          <Button variant="secondary" type="button" onClick={ouvrirNiveau} className="ml-auto">
            <Pencil />
            Mettre à jour le niveau de confiance
          </Button>
        ) : null}
      </div>
    </div>
  )
}
