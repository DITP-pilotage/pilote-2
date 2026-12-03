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

// Une entrée du fil se lit : l'écriture passe par la modale, que « Modifier » ouvre.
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
    <article className="py-3.5 last:pb-0">
      {/* Hauteur du bouton « Modifier » : les entrées gardent le même rythme, que
          l'utilisateur puisse les modifier ou non. */}
      <div className="flex min-h-8 flex-wrap items-center gap-x-3 gap-y-1 text-[13px]">
        {/* Un élément tout juste publié charge son niveau sans suspendre tout le fil. */}
        {avecNiveau ? (
          <Suspense fallback={null}>
            <NiveauDuCommentaire commentaireId={commentaire.id} />
          </Suspense>
        ) : null}
        <span className="font-medium text-text">
          {avecNiveau ? 'Niveau de confiance' : 'Commentaire'}
        </span>
        <span className="text-text-subtle">{formatDateHeureFr(commentaire.updatedAt)}</span>
        <span className="text-text-subtle">{libelleAuteur(commentaire.auteurModification)}</span>
        {peutModifier ? (
          <Button variant="tertiary" type="button" onClick={onModifier} className="-mr-3 ml-auto">
            <Pencil />
            Modifier
          </Button>
        ) : null}
      </div>
      <div className="mt-1.5 max-w-[78ch]">
        <ContenuRepliable html={commentaire.contenu} />
      </div>
    </article>
  )
}
