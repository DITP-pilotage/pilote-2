import { couleurIndice } from '@/components/commentaires/niveauConfianceAffichage'
import { type CategorieConfiance, NON_RENSEIGNE } from '@/components/widgets/carteConfiance'

export type CategorieColor = {
  selection: string
  fill: string
  ring: string
}

const NON_RENSEIGNE_COLOR: CategorieColor = {
  selection: 'border-text-muted bg-surface-muted text-text-muted',
  fill: 'bg-confiance-non-renseigne',
  ring: 'stroke-confiance-non-renseigne',
}

// Couleurs d'une catégorie du bloc, « Non renseigné » compris.
export const colorOfCategorie = (categorie: CategorieConfiance): CategorieColor =>
  categorie === NON_RENSEIGNE ? NON_RENSEIGNE_COLOR : couleurIndice(categorie)
