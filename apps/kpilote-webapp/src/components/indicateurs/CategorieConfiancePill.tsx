import { type ReactNode } from 'react'

import { couleurIndice, iconeMeteoIndice } from '@/components/commentaires/niveauConfianceAffichage'
import {
  type CategorieConfiance,
  labelOfCategorie,
  NON_RENSEIGNE,
} from '@/components/widgets/carteConfiance'
import { Pill } from '@pilote/kpilote-ui/Pill'

const pillClassOf = (categorie: CategorieConfiance): string => {
  if (categorie === NON_RENSEIGNE) return 'bg-surface-muted text-text-muted'
  return couleurIndice(categorie).badge
}

// Le picto météo accompagne chaque niveau, comme dans le sélecteur. Un compteur, quand
// la pastille résume plusieurs indicateurs, suit le libellé.
export function CategorieConfiancePill({
  categorie,
  count,
}: {
  categorie: CategorieConfiance
  count?: ReactNode
}) {
  return (
    <Pill className={pillClassOf(categorie)}>
      {categorie === NON_RENSEIGNE ? null : (
        <img src={iconeMeteoIndice(categorie)} alt="" aria-hidden className="h-4 w-auto shrink-0" />
      )}
      {labelOfCategorie(categorie)}
      {count === undefined ? null : <span className="tabular-nums">{count}</span>}
    </Pill>
  )
}
