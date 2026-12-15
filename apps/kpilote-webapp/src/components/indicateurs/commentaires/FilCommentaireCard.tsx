import { type CommentaireApiModel } from '@pilote/kpilote-shared/commentaire'
import { useSuspenseQuery } from '@tanstack/react-query'
import { Pencil } from 'lucide-react'
import { type FocusEvent, Suspense, useEffect, useRef } from 'react'

import { typeAvecNiveauConfiance } from '@/api/commentaires'
import { useCommentaireConfig } from '@/components/commentaires/CommentaireConfigContext'
import { ContenuRepliable } from '@/components/commentaires/ContenuRepliable'
import { libelleAuteur } from '@/components/commentaires/libelleAuteur'
import { useCanEditCommentaire } from '@/components/indicateurs/commentaires/useCanEditCommentaire'
import { CategorieConfiancePill } from '@/components/indicateurs/CategorieConfiancePill'
import { clsxm } from '@/lib/clsxm'
import { formatDateHeureFr } from '@/lib/format'
import { IconButton } from '@pilote/kpilote-ui/IconButton'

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
  focusRequest = null,
  onFocusEnd,
}: {
  commentaire: CommentaireApiModel
  onModifier: () => void
  /** Demande de montrer ce commentaire (un lien de la synthèse), ou `null`. */
  focusRequest?: number | null
  /** Le lecteur est passé à autre chose : le contour se retire. */
  onFocusEnd?: () => void
}) {
  const canEdit = useCanEditCommentaire(commentaire)
  const avecNiveau = typeAvecNiveauConfiance(commentaire.type)
  const articleRef = useRef<HTMLElement>(null)
  const isFocused = focusRequest !== null

  // L'entrée vient au milieu de l'écran et prend le focus : le clavier repart d'elle, et
  // un lecteur d'écran l'annonce.
  useEffect(() => {
    if (focusRequest === null) return
    const article = articleRef.current
    article?.scrollIntoView({ block: 'center', behavior: 'smooth' })
    article?.focus({ preventScroll: true })
  }, [focusRequest])

  const onBlur = (event: FocusEvent<HTMLElement>) => {
    if (!isFocused) return
    if (event.currentTarget.contains(event.relatedTarget)) return
    onFocusEnd?.()
  }

  return (
    <article
      ref={articleRef}
      tabIndex={-1}
      onBlur={onBlur}
      className="py-3.5 last:pb-0 focus:outline-none"
    >
      <div
        className={clsxm(
          // Le contour dit lequel des commentaires le lien visait.
          isFocused && 'rounded-md outline outline-2 outline-offset-4 outline-primary',
        )}
      >
        {/* Hauteur du bouton de modification : les entrées gardent le même rythme, que
            l'utilisateur puisse les modifier ou non. */}
        <div className="flex min-h-8 flex-wrap items-center gap-x-3 gap-y-1 text-ui">
          <span className="font-medium text-text">
            {avecNiveau ? 'Indice de confiance' : 'Commentaire'}
          </span>
          {/* Un élément tout juste publié charge son niveau sans suspendre tout le fil. */}
          {avecNiveau ? (
            <Suspense fallback={null}>
              <NiveauDuCommentaire commentaireId={commentaire.id} />
            </Suspense>
          ) : null}
          <span className="text-text-subtle">{formatDateHeureFr(commentaire.updatedAt)}</span>
          <span className="text-text-subtle">{libelleAuteur(commentaire.auteurModification)}</span>
          {canEdit ? (
            <IconButton
              label={avecNiveau ? 'Modifier l’indice de confiance' : 'Modifier le commentaire'}
              onClick={onModifier}
              className="-mr-2 ml-auto"
            >
              <Pencil />
            </IconButton>
          ) : null}
        </div>
        <div className="mt-1.5">
          <ContenuRepliable html={commentaire.contenu} openRequest={focusRequest} />
        </div>
      </div>
    </article>
  )
}
