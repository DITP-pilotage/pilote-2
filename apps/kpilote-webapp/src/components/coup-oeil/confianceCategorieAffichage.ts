import { couleurIndice } from '@/components/commentaires/niveauConfianceAffichage'
import { type CategorieConfiance, NON_RENSEIGNE } from '@/components/widgets/carteConfiance'

export type ConfianceCategorieCouleur = {
  selection: string
  aplat: string
  anneau: string
}

const NON_RENSEIGNE_COULEUR: ConfianceCategorieCouleur = {
  selection: 'border-text-muted bg-surface-muted text-text-muted',
  aplat: 'bg-confiance-non-renseigne',
  anneau: 'stroke-confiance-non-renseigne',
}

// Couleurs d'une catégorie du bloc, « Non renseigné » compris.
export const couleurCategorie = (categorie: CategorieConfiance): ConfianceCategorieCouleur =>
  categorie === NON_RENSEIGNE ? NON_RENSEIGNE_COULEUR : couleurIndice(categorie)
