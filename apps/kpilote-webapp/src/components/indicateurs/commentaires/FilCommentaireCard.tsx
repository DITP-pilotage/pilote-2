import { type CommentaireApiModel } from '@pilote/kpilote-shared/commentaire'
import { useSuspenseQuery } from '@tanstack/react-query'
import { Pencil } from 'lucide-react'
import { Suspense } from 'react'

import { auth } from '@/auth'
import { typeAvecNiveauConfiance } from '@/api/commentaires'
import { useCommentaireConfig } from '@/components/commentaires/CommentaireConfigContext'
import { ContenuRepliable } from '@/components/commentaires/ContenuRepliable'
import { libelleAuteur } from '@/components/commentaires/libelleAuteur'
import { CategorieConfiancePill } from '@/components/indicateurs/CategorieConfiancePill'
import { formatDateHeureFr } from '@/lib/format'
import { Button } from '@pilote/kpilote-ui/Button'

function NiveauDuCommentaire({ commentaireId }: { commentaireId: string }) {
  const { niveauPourCommentaireQueryOptions } = useCommentaireConfig()
  const { data: niveau } = useSuspenseQuery(niveauPourCommentaireQueryOptions(commentaireId))
  if (!niveau) return null
  return <CategorieConfiancePill categorie={niveau.indice} />
}

// Une carte du fil se lit : l'écriture passe par la modale, que « Modifier » ouvre.
export function FilCommentaireCard({
  commentaire,
  onModifier,
}: {
  commentaire: CommentaireApiModel
  onModifier: () => void
}) {
  const canWrite = useCommentaireConfig().useCanWrite()
  // L'édition est réservée à l'auteur, qui doit aussi avoir le droit d'écriture.
  const peutModifier = canWrite && commentaire.auteurCreation.id === auth.user?.userId
  const avecNiveau = typeAvecNiveauConfiance(commentaire.type)

  return (
    <article className="flex flex-col gap-3 rounded-xl border border-border bg-surface px-6 py-5">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-2 text-sm text-text-muted">
        {/* Un élément tout juste publié charge son niveau sans suspendre tout le fil. */}
        {avecNiveau ? (
          <Suspense fallback={null}>
            <NiveauDuCommentaire commentaireId={commentaire.id} />
          </Suspense>
        ) : null}
        <span className="font-bold text-text">
          {avecNiveau ? 'Niveau de confiance' : 'Commentaire'}
        </span>
        <span aria-hidden>·</span>
        <span>{formatDateHeureFr(commentaire.updatedAt)}</span>
        <span aria-hidden>·</span>
        <span>{libelleAuteur(commentaire.auteurModification)}</span>
        {peutModifier ? (
          <Button
            variant="tertiary"
            size="sm"
            type="button"
            onClick={onModifier}
            className="ml-auto"
          >
            <Pencil />
            Modifier
          </Button>
        ) : null}
      </div>
      <ContenuRepliable html={commentaire.contenu} />
    </article>
  )
}
