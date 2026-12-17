import { couleurIndice } from '@/components/commentaires/niveauConfianceAffichage'
import { type CategorieConfiance, NON_RENSEIGNE } from '@/components/widgets/carteConfiance'

export type CategorieColor = {
  selection: string
  ring: string
}

const NON_RENSEIGNE_COLOR: CategorieColor = {
  // Contour marqué comme les autres niveaux : sans lui, la pastille sélectionnée
  // semblait désactivée.
  selection: 'border-text-muted bg-surface-muted text-text ring-1 ring-text-muted',
  // Le gris de la carte des niveaux, trop clair, ne se distinguerait pas des segments
  // estompés quand « Non renseigné » est sélectionné.
  ring: 'stroke-border-strong',
}

// Couleurs d'une catégorie du bloc, « Non renseigné » compris.
export const colorOfCategorie = (categorie: CategorieConfiance): CategorieColor =>
  categorie === NON_RENSEIGNE ? NON_RENSEIGNE_COLOR : couleurIndice(categorie)
