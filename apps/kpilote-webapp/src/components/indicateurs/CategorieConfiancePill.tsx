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

// Le picto météo accompagne chaque niveau, comme dans le sélecteur.
export function CategorieConfiancePill({ categorie }: { categorie: CategorieConfiance }) {
  return (
    <Pill className={pillClassOf(categorie)}>
      {categorie === NON_RENSEIGNE ? null : (
        <img src={iconeMeteoIndice(categorie)} alt="" aria-hidden className="h-4 w-auto shrink-0" />
      )}
      {labelOfCategorie(categorie)}
    </Pill>
  )
}
