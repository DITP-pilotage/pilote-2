import { Check } from 'lucide-react'

import { couleurIndice, iconeMeteoIndice } from '@/components/commentaires/niveauConfianceAffichage'
import {
  type CategorieConfiance,
  labelOfCategorie,
  NON_RENSEIGNE,
} from '@/components/widgets/carteConfiance'
import { clsxm } from '@/lib/clsxm'

const NON_RENSEIGNE_CLASSES = {
  selection: 'border-text-muted bg-surface-muted text-text-muted ring-1 ring-text-muted',
  inactif: 'border-surface-muted bg-surface-muted text-text-muted hover:border-text-muted',
}

const toggleClassesOf = ({
  categorie,
  isSelected,
}: {
  categorie: CategorieConfiance
  isSelected: boolean
}): string => {
  const couleur = categorie === NON_RENSEIGNE ? NON_RENSEIGNE_CLASSES : couleurIndice(categorie)
  return isSelected ? couleur.selection : couleur.inactif
}

// Une catégorie vide ne filtre rien : elle reste lisible mais ne se clique plus,
// sauf si elle est déjà sélectionnée, pour pouvoir la retirer.
export function ConfianceToggle({
  categorie,
  count,
  isSelected,
  onToggle,
}: {
  categorie: CategorieConfiance
  count: number
  isSelected: boolean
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
        'inline-flex cursor-pointer items-center gap-1.5 rounded-md border px-2.5 py-1 text-xs font-bold uppercase transition-colors',
        'disabled:cursor-default disabled:opacity-45 disabled:hover:border-transparent',
        toggleClassesOf({ categorie, isSelected }),
      )}
    >
      {isSelected ? <Check className="size-3.5" aria-hidden /> : null}
      {categorie === NON_RENSEIGNE ? null : (
        <img src={iconeMeteoIndice(categorie)} alt="" aria-hidden className="h-4 w-auto" />
      )}
      {labelOfCategorie(categorie)}
      <span className="tabular-nums">{count}</span>
    </button>
  )
}
