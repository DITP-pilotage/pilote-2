import { groupBy, memoize } from 'es-toolkit'

import { type Combinaison, type Cube, findCombinaison, isCombinaisonLue, isFedBy } from '@/axe/cube'
import { type Selection } from '@/axe/modalites'
import { type IndividuRef } from '@/individu/individuRef'
import { type SaisiesCellule } from '@/valeurAvancement/cellule'
import { type SaisieTronquee } from '@/valeurAvancement/serieCellule'

// Une cellule telle que le calcul la lit : un individu et une combinaison du cube.
export type CelluleCalcul = { individu: IndividuRef; combinaison: Combinaison }

// Les saisies d'un lot, par cellule.
export type SaisiesIndex = {
  // Les saisies faites sur cette cellule exactement.
  saisiesOf: (cellule: CelluleCalcul) => ReadonlyArray<SaisieTronquee> | undefined
  // L'individu a au moins une saisie qui alimente la cellule, toutes dates confondues. Une
  // cellule jamais observée n'est pas attendue (« cube creux ») : elle ne compte ni comme 0
  // ni comme une valeur manquante.
  isObserved: (cellule: CelluleCalcul) => boolean
}

// La combinaison des saisies faites sur `combinaisonId`, si elles sont lues.
export const findCombinaisonSaisie = ({
  cube,
  modalitesByCombinaison,
  combinaisonId,
}: {
  cube: Cube
  // Une combinaison absente n'a pas de modalité (la combinaison vide).
  modalitesByCombinaison: ReadonlyMap<string, Selection>
  combinaisonId: string
}): Combinaison | undefined => {
  const selection = modalitesByCombinaison.get(combinaisonId) ?? new Map()
  const combinaison = findCombinaison({ cube, selection })
  return combinaison && isCombinaisonLue(combinaison) ? combinaison : undefined
}

// Écarte les cellules sans saisie et celles qu'un axe calcule.
export const indexSaisies = ({
  cube,
  cellules,
  modalitesByCombinaison,
}: {
  cube: Cube
  cellules: ReadonlyArray<SaisiesCellule>
  modalitesByCombinaison: ReadonlyMap<string, Selection>
}): SaisiesIndex => {
  // Un lot porte les mêmes combinaisons sur tous ses individus.
  const combinaisonOf = memoize((combinaisonId: string) =>
    findCombinaisonSaisie({ cube, modalitesByCombinaison, combinaisonId }),
  )
  const cellulesLues = cellules.flatMap(({ individuId, combinaisonId, saisies }) => {
    const combinaison = combinaisonOf(combinaisonId)
    return combinaison && saisies.length > 0 ? [{ individuId, combinaison, saisies }] : []
  })
  const cellulesByIndividu = groupBy(cellulesLues, (cellule) => cellule.individuId)
  const cellulesOf = (individu: IndividuRef) => cellulesByIndividu[individu.id] ?? []

  return {
    saisiesOf: ({ individu, combinaison }) =>
      cellulesOf(individu).find((cellule) => cellule.combinaison.key === combinaison.key)?.saisies,
    isObserved: ({ individu, combinaison }) =>
      cellulesOf(individu).some((cellule) => isFedBy({ combinaison, saisie: cellule.combinaison })),
  }
}
