import { type FonctionAgregationAxe } from '@pilote/kpilote-shared/axe'

// Axes et modalités tels que le calcul des séries les reçoit. Il les range aussitôt en
// cube (`axe/cube.ts`), où se lisent toutes les règles des axes.

export type AxeCalcul = {
  id: string
  // NONE : aucun niveau de l'axe ne se calcule, chacun se saisit.
  fonction: FonctionAgregationAxe
}

export type ModaliteCalcul = {
  id: string
  publicId: string
  axeId: string
  parentId: string | null
}

// axeId → modaliteId ; un axe absent désigne sa marginale.
export type Selection = ReadonlyMap<string, string>
