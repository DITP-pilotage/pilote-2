import { type FonctionAgregation } from '@pilote/kpilote-shared/indicateur'

import { Decimal } from '@/framework/decimal'
import { getFonctionAgregation, type IndividuHierarchy } from '@/indicateur/individuHierarchy'

// Même règle que `getFonctionAgregation`, pour un appelant qui n'a que l'id de l'individu
// (les objectifs) : son référentiel se lit alors dans `referentielByIndividu`.
export const getFonctionAgregationActive = ({
  individuId,
  hierarchy,
}: {
  individuId: string
  hierarchy: IndividuHierarchy & { referentielByIndividu: ReadonlyMap<string, string> }
}): FonctionAgregation | null => {
  const referentielId = hierarchy.referentielByIndividu.get(individuId)
  if (!referentielId) return null
  return getFonctionAgregation({ hierarchy, individu: { id: individuId, referentielId } })
}

// Précondition : `valeurs` est non vide et `fonction` est active (≠ 'NONE').
// `AVG` est une moyenne arithmétique simple non pondérée.
export const aggregate = ({
  valeurs,
  fonction,
}: {
  valeurs: ReadonlyArray<Decimal>
  fonction: FonctionAgregation
}): Decimal => {
  const somme = valeurs.reduce((acc, valeur) => acc.plus(valeur), new Decimal(0))
  switch (fonction) {
    case 'SUM':
      return somme
    case 'AVG':
      return somme.dividedBy(valeurs.length)
    case 'NONE':
      throw new Error(
        "aggregate appelé avec fonction 'NONE' : une dérivation ne devrait pas être déclenchée " +
          "lorsque l'agrégation est désactivée.",
      )
  }
}
