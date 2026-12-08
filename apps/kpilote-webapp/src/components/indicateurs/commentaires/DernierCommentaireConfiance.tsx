import { type CommentaireApiModel } from '@pilote/kpilote-shared/commentaire'

import { libelleAuteur } from '@/components/commentaires/libelleAuteur'
import { RenduContenuHtml } from '@/components/editeur-riche/RenduContenuHtml'
import { formatDateFr } from '@/lib/format'

// La justification du dernier niveau publié, coupée à quelques lignes : la synthèse
// garde la hauteur de la partie chiffrée, le texte entier se lit dans l'historique.
// Un niveau ancien peut avoir été publié sans justification : seuls sa date et son
// auteur s'affichent alors.
export function DernierCommentaireConfiance({ commentaire }: { commentaire: CommentaireApiModel }) {
  return (
    <div className="mt-2">
      <p className="text-ui text-text-subtle">
        <span className="font-medium text-text">Dernier commentaire</span>
        {' · '}
        {formatDateFr(commentaire.updatedAt)}
        {' · '}
        {libelleAuteur(commentaire.auteurModification)}
      </p>
      {commentaire.contenu ? (
        <RenduContenuHtml
          html={commentaire.contenu}
          className="mt-1.5 line-clamp-5 max-w-comment text-sm leading-relaxed text-text"
        />
      ) : null}
    </div>
  )
}
