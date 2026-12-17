import { isFonctionCalculAxe } from '@pilote/kpilote-shared/axe'
import { toMap } from '@pilote/kpilote-shared/record'
import { groupBy, mapValues } from 'es-toolkit'

import {
  type ArbreModalites,
  type AxeCalcul,
  descendsFrom,
  isNiveauCalcule,
  isTous,
  type Selection,
} from '@/axe/modalites'
import { type Cellule } from '@/valeurAvancement/cellule'

// Ce qui a été saisi pour un individu, toutes dates confondues (le « cube
// creux ») : seules les modalités observées au moins une fois sont attendues.

// Combinaison lue qui porte au moins une valeur pour un individu (aucune
// modalité pour la combinaison vide).
export type ObservedCombinaison = {
  combinaisonId: string
  modaliteByAxe: ReadonlyMap<string, string>
}

// Les combinaisons observées de chaque individu, à partir des cellules qui
// portent au moins une saisie. Une combinaison absente de
// `modalitesByCombinaison` n'a pas de modalité (la combinaison vide).
export const groupObservedCombinaisons = ({
  cellules,
  modalitesByCombinaison,
}: {
  cellules: ReadonlyArray<Cellule>
  modalitesByCombinaison: ReadonlyMap<string, ReadonlyMap<string, string>>
}): Map<string, ObservedCombinaison[]> =>
  toMap(
    mapValues(
      groupBy(cellules, (cellule) => cellule.individuId),
      (cellulesIndividu) =>
        cellulesIndividu.map(({ combinaisonId }) => ({
          combinaisonId,
          modaliteByAxe: modalitesByCombinaison.get(combinaisonId) ?? new Map<string, string>(),
        })),
    ),
  )

// Une saisie n'est lue que si rien ne calcule sa cellule : sur un axe calculé
// (SUM, AVG), sa modalité est une feuille ; sur un axe sans calcul (NONE), tout
// niveau convient, « Tous » compris. Une saisie sur un niveau calculé est gardée
// mais ignorée, comme celle d'un individu agrégé.
export const isCombinaisonLue = ({
  axes,
  arbre,
  modaliteByAxe,
}: {
  axes: ReadonlyArray<AxeCalcul>
  arbre: ArbreModalites
  modaliteByAxe: ReadonlyMap<string, string>
}): boolean =>
  axes.every((axe) => !isNiveauCalcule({ axe, arbre, modaliteId: modaliteByAxe.get(axe.id) }))

// Une combinaison lue tombe sous une sélection si, sur chaque axe calculé, sa
// modalité est la modalité choisie ou l'une de ses descendantes (« Tous »
// couvre tout) ; sur un axe sans calcul, la sélection se lit telle quelle : sa
// modalité est exactement celle choisie, ou l'axe est absent des deux.
export const fallsUnder = ({
  axes,
  arbre,
  modaliteByAxe,
  selection,
}: {
  axes: ReadonlyArray<AxeCalcul>
  arbre: ArbreModalites
  modaliteByAxe: ReadonlyMap<string, string>
  selection: Selection
}): boolean =>
  axes.every((axe) => {
    const observedModalite = modaliteByAxe.get(axe.id)
    const selectedModalite = selection.get(axe.id)
    if (!isFonctionCalculAxe(axe.fonction)) return observedModalite === selectedModalite
    if (isTous(selectedModalite)) return true
    // Garde de typage : une combinaison lue a une feuille sur chaque axe calculé
    // (`isCombinaisonLue`), elle n'y est jamais sur « Tous ».
    if (isTous(observedModalite)) return false
    return descendsFrom({ arbre, modaliteId: observedModalite, ancestor: selectedModalite })
  })

// Une sélection est attendue si une combinaison observée de l'individu tombe dessous.
export const isObserved = ({
  axes,
  arbre,
  observed,
  selection,
}: {
  axes: ReadonlyArray<AxeCalcul>
  arbre: ArbreModalites
  observed: ReadonlyArray<ObservedCombinaison>
  selection: Selection
}): boolean =>
  observed.some((combinaison) =>
    fallsUnder({ axes, arbre, modaliteByAxe: combinaison.modaliteByAxe, selection }),
  )

// La combinaison observée qui correspond exactement à une sélection complète
// (sans axe : la combinaison vide).
export const findObservedCombinaison = ({
  axes,
  observed,
  selection,
}: {
  axes: ReadonlyArray<AxeCalcul>
  observed: ReadonlyArray<ObservedCombinaison>
  selection: Selection
}): ObservedCombinaison | undefined =>
  observed.find((combinaison) =>
    axes.every((axe) => combinaison.modaliteByAxe.get(axe.id) === selection.get(axe.id)),
  )
