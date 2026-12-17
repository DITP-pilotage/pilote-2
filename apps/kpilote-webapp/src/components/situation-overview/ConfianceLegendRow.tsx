import { NumberSkeleton } from '@pilote/kpilote-ui/NumberSkeleton'

import { CategorieConfiancePill } from '@/components/indicateurs/CategorieConfiancePill'
import { colorOfCategorie } from '@/components/situation-overview/categorieColor'
import { type CategorieConfiance } from '@/components/widgets/carteConfiance'
import { clsxm } from '@/lib/clsxm'

// Étiquette de la légende de l'anneau, cliquable comme filtre : la pastille de niveau
// des cartes, cerclée de sa couleur une fois sélectionnée. Une catégorie vide ne
// filtre rien : elle ne se clique plus, sauf si elle est déjà sélectionnée, pour
// pouvoir la retirer. Quand d'autres sont sélectionnées, elle s'estompe. Tant que
// les compteurs ne sont pas arrivés (`count` absent), un squelette tient la place du nombre.
export function ConfianceLegendRow({
  categorie,
  count,
  isSelected,
  isDimmed,
  onToggle,
}: {
  categorie: CategorieConfiance
  count: number | undefined
  isSelected: boolean
  isDimmed: boolean
  onToggle: () => void
}) {
  const isEmpty = count === 0 && !isSelected
  return (
    <button
      type="button"
      aria-pressed={isSelected}
      disabled={isEmpty}
      onClick={onToggle}
      className={clsxm(
        'inline-flex cursor-pointer rounded-full transition-[filter,opacity] duration-200',
        'enabled:hover:brightness-95 disabled:cursor-default disabled:opacity-45',
        isSelected && colorOfCategorie(categorie).selection,
        isDimmed && 'opacity-70',
      )}
    >
      <CategorieConfiancePill categorie={categorie} count={count ?? <NumberSkeleton />} />
    </button>
  )
}
