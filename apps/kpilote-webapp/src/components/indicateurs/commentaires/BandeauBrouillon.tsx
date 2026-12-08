import { type CommentaireApiModel } from '@pilote/kpilote-shared/commentaire'

import { formatDateHeureFr } from '@/lib/format'
import { Button } from '@pilote/kpilote-ui/Button'
import { Callout } from '@pilote/kpilote-ui/Callout'

export type TypeBrouillon = 'niveau' | 'commentaire'

const LIBELLE_BROUILLON: Record<TypeBrouillon, string> = {
  niveau: 'un brouillon de niveau de confiance',
  commentaire: 'un brouillon de commentaire',
}

// Un brouillon en cours se signale au-dessus du fil et se reprend dans sa modale.
export function BandeauBrouillon({
  brouillon,
  type,
  onReprendre,
}: {
  brouillon: CommentaireApiModel
  type: TypeBrouillon
  onReprendre: () => void
}) {
  return (
    <Callout>
      <div className="flex flex-wrap items-center justify-between gap-3">
        <span>
          Vous avez {LIBELLE_BROUILLON[type]}, enregistré le{' '}
          {formatDateHeureFr(brouillon.updatedAt)}. Il reste visible par vous seul tant qu'il n'est
          pas publié.
        </span>
        <Button variant="secondary" size="sm" type="button" onClick={onReprendre}>
          Reprendre le brouillon
        </Button>
      </div>
    </Callout>
  )
}
