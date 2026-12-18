import { type FonctionAgregation } from '@pilote/kpilote-shared/indicateur'

import { type IndividuRef } from '@/valeurAvancement/resolveSerieNoeud'

// La hiérarchie des individus telle qu'un indicateur la lit : qui a quels enfants, et quels
// référentiels se calculent à partir d'eux.
export type IndividuHierarchy = {
  enfantsByParent: ReadonlyMap<string, ReadonlyArray<IndividuRef>>
  // Un référentiel absent n'est pas lié à l'indicateur : ses individus sont saisis.
  fonctionAgregationByReferentiel: ReadonlyMap<string, FonctionAgregation>
}

export const listEnfants = ({
  hierarchy,
  individu,
}: {
  hierarchy: Pick<IndividuHierarchy, 'enfantsByParent'>
  individu: Pick<IndividuRef, 'id'>
}): ReadonlyArray<IndividuRef> => hierarchy.enfantsByParent.get(individu.id) ?? []

// La fonction qui calcule l'individu à partir de ses enfants ; null s'il est saisi. Un
// individu est agrégé pour cet indicateur s'il a au moins un enfant direct et que son
// référentiel y est lié avec une fonction autre que NONE.
export const getFonctionAgregation = ({
  hierarchy,
  individu,
}: {
  hierarchy: IndividuHierarchy
  individu: Pick<IndividuRef, 'id' | 'referentielId'>
}): FonctionAgregation | null => {
  if (listEnfants({ hierarchy, individu }).length === 0) return null
  const fonction = hierarchy.fonctionAgregationByReferentiel.get(individu.referentielId)
  if (!fonction || fonction === 'NONE') return null
  return fonction
}
