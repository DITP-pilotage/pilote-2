import { type CommentaireApiModel } from '@pilote/kpilote-shared/commentaire'

import { formatDateHeureFr } from '@/lib/format'
import { Button } from '@pilote/kpilote-ui/Button'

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
    // Une ligne discrète : le brouillon se signale sans concurrencer l'action principale.
    <div className="flex flex-wrap items-center justify-between gap-x-4 gap-y-2.5 rounded-lg border border-border bg-surface-muted py-2.5 pl-3.5 pr-3 text-[13px] leading-[18px] text-text">
      <span className="min-w-[280px] flex-1">
        Vous avez {LIBELLE_BROUILLON[type]}, enregistré le {formatDateHeureFr(brouillon.updatedAt)}.
        Il reste visible par vous seul tant qu'il n'est pas publié.
      </span>
      <Button variant="secondary" type="button" onClick={onReprendre}>
        Reprendre le brouillon
      </Button>
    </div>
  )
}
