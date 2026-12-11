import { type Decomposition } from '@/lib/axes/decomposition'
import { type AxeWithModalites, type SelectionModalites } from '@/lib/axes/selection'

/** Axe décomposé et ses modalités affichées, ou `null` sans décomposition. */
export type EvolutionDecomposition = { axe: AxeWithModalites; value: Decomposition } | null

/** Clé de la sélection courante parmi les séries : l'« ensemble » des modalités décomposées. */
export const ENSEMBLE_SERIE_KEY = 'ensemble'

/** Une combinaison lue par l'évolution : une courbe du graphique, des lignes du tableau. */
export type EvolutionSerie = {
  key: string
  /** Lecture de la combinaison, comme pour les sélecteurs de la fiche. */
  modalites: ReadonlyArray<string>
  /** Modalité choisie par axe pour cette combinaison. */
  selection: SelectionModalites
}

// Sans décomposition, la sélection courante. Décomposé, une combinaison par modalité de
// l'axe, précédée de la sélection courante si on affiche l'ensemble.
export const listEvolutionSeries = ({
  selection,
  modalites,
  decomposition,
  showEnsemble,
}: {
  selection: SelectionModalites
  modalites: ReadonlyArray<string>
  decomposition: EvolutionDecomposition
  showEnsemble: boolean
}): EvolutionSerie[] => {
  const ensemble: EvolutionSerie = { key: ENSEMBLE_SERIE_KEY, modalites, selection }
  if (decomposition === null) return [ensemble]
  const modaliteSeries = decomposition.value.series.map((serie): EvolutionSerie => ({
    key: serie.modalite.id,
    modalites: serie.modalites,
    selection: new Map(selection).set(decomposition.axe.id, serie.modalite.id),
  }))
  return showEnsemble ? [ensemble, ...modaliteSeries] : modaliteSeries
}
