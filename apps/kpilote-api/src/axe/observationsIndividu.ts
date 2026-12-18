import { isFonctionCalculAxe } from '@pilote/kpilote-shared/axe'
import { toMap } from '@pilote/kpilote-shared/record'
import { groupBy, mapValues } from 'es-toolkit'

import {
  type ArbreModalites,
  type AxeCalcul,
  descendsFrom,
  isNiveauCalcule,
  isMarginale,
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
// niveau convient, marginale comprise. Une saisie sur un niveau calculé est gardée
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

// La combinaison d'une saisie est-elle dans la sélection ? Le moteur ne calcule
// que les sélections qui contiennent au moins une saisie (cube creux).
//
// On regarde chaque axe :
// - axe calculé (SUM, AVG) : la combinaison est dans la sélection si sa modalité
//   est celle de la sélection ou en descend. La marginale contient toutes les
//   saisies de l'axe.
// - axe sans calcul (NONE) : aucun niveau ne se calcule à partir de ceux du
//   dessous, donc la combinaison n'est que dans sa propre modalité, ou dans la
//   marginale si elle est elle-même saisie sur la marginale.
//
//   saisie        sélection     axe Âge en SUM        axe Âge en NONE
//   16-17 ans     16-17 ans     dedans                dedans
//   16-17 ans     Jeunes        dedans                dehors
//   16-17 ans     marginale     dedans                dehors
//   marginale     marginale     saisie jamais lue     dedans
export const isCombinaisonInSelection = ({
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
    if (isMarginale(selectedModalite)) return true
    // Garde de typage : une combinaison lue a une feuille sur chaque axe calculé
    // (`isCombinaisonLue`), elle n'y est jamais sur la marginale.
    if (isMarginale(observedModalite)) return false
    return descendsFrom({ arbre, modaliteId: observedModalite, ancestor: selectedModalite })
  })

// Une sélection est attendue si elle contient une combinaison observée de l'individu.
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
    isCombinaisonInSelection({ axes, arbre, modaliteByAxe: combinaison.modaliteByAxe, selection }),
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
