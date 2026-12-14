import { Check } from 'lucide-react'

import { iconeMeteoIndice } from '@/components/commentaires/niveauConfianceAffichage'
import { couleurCategorie } from '@/components/coup-oeil/confianceCategorieAffichage'
import {
  type CategorieConfiance,
  labelOfCategorie,
  NON_RENSEIGNE,
} from '@/components/widgets/carteConfiance'
import { clsxm } from '@/lib/clsxm'

// Étiquette de la légende de l'anneau, cliquable comme filtre. Une catégorie vide ne
// filtre rien : elle ne se clique plus, sauf si elle est déjà sélectionnée, pour
// pouvoir la retirer. Quand d'autres sont sélectionnées, elle s'estompe.
export function ConfianceLegendRow({
  categorie,
  count,
  isSelected,
  isDimmed,
  onToggle,
}: {
  categorie: CategorieConfiance
  count: number
  isSelected: boolean
  isDimmed: boolean
  onToggle: () => void
}) {
  const couleur = couleurCategorie(categorie)
  const isEmpty = count === 0 && !isSelected
  return (
    <button
      type="button"
      aria-pressed={isSelected}
      disabled={isEmpty}
      onClick={onToggle}
      className={clsxm(
        'inline-flex cursor-pointer items-center gap-2 rounded-md border px-2.5 py-1 text-left text-sm transition-[background-color,opacity] duration-200',
        'disabled:cursor-default disabled:opacity-45',
        isSelected ? couleur.selection : 'border-border enabled:hover:bg-surface-muted',
        isDimmed && 'opacity-50',
      )}
    >
      <span className={clsxm('size-2.5 rounded-full', couleur.aplat)} aria-hidden />
      {categorie === NON_RENSEIGNE ? (
        <span
          aria-hidden
          className="size-3.5 rounded-full border-2 border-dashed border-text-muted"
        />
      ) : (
        <img src={iconeMeteoIndice(categorie)} alt="" aria-hidden className="h-5 w-auto" />
      )}
      <span className={clsxm('whitespace-nowrap', isSelected ? 'font-bold' : 'text-text')}>
        {labelOfCategorie(categorie)}
      </span>
      <span className="font-extrabold tabular-nums">{count}</span>
      {isSelected ? <Check className="size-4" aria-hidden /> : null}
    </button>
  )
}
