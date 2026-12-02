import { couleurIndice } from '@/components/commentaires/niveauConfianceAffichage'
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

export function CategorieConfiancePill({ categorie }: { categorie: CategorieConfiance }) {
  return <Pill className={pillClassOf(categorie)}>{labelOfCategorie(categorie)}</Pill>
}
