import { type UniteIndicateurApiModel } from '@pilote/kpilote-shared/indicateur'

import { isMonthInRange } from '@/components/indicateurs/evolutionPeriod'
import {
  type EvolutionDecomposition,
  type EvolutionSerie,
} from '@/components/indicateurs/evolutionSeries'
import { type MonthlySeries, type MonthRange } from '@/components/indicateurs/MonthlySeries'
import { type AxeWithModalites, type SelectionModalites } from '@/lib/axes/selection'
import { formatDifferenceFr, formatMonthYearNumericFr, formatNumberFr } from '@/lib/format'
import { type CelluleGrille, type ColonneGrille, type LigneGrille } from '@/lib/grilleValeurs'

// Le tableau d'évolution reprend les séries du graphique : une ligne par mois et par
// combinaison qui a une valeur, du mois le plus récent au plus ancien.

const EMPTY_TEXT = '-'
const ENSEMBLE_LABEL = 'Ensemble'

// Un tableau de trois mois se lit comme une grille, pas comme un bloc vide. Huit lignes
// approchent la hauteur du graphique sans la dépasser, même avec un en-tête sur deux
// lignes : la grille ne défile pas pour des lignes vides.
export const MIN_EVOLUTION_LIGNES = 8

const modaliteLabelsOf = ({
  axes,
  selection,
}: {
  axes: ReadonlyArray<AxeWithModalites>
  selection: SelectionModalites
}): string[] =>
  axes.map((axe) => {
    const modaliteId = selection.get(axe.id)
    return axe.modalites.find((modalite) => modalite.id === modaliteId)?.nom ?? ENSEMBLE_LABEL
  })

// Les axes n'ont de colonne que décomposés : sans décomposition, une seule combinaison est
// lue, déjà dite par les sélecteurs de la fiche.
export const listEvolutionTableAxes = ({
  axes,
  decomposition,
}: {
  axes: ReadonlyArray<AxeWithModalites>
  decomposition: EvolutionDecomposition
}): ReadonlyArray<AxeWithModalites> => (decomposition === null ? [] : axes)

export const listEvolutionColonnes = ({
  axes,
  hasObjectif,
}: {
  axes: ReadonlyArray<AxeWithModalites>
  hasObjectif: boolean
}): ColonneGrille[] => [
  { type: 'DATE', label: 'Mois' },
  ...axes.map((axe, rang): ColonneGrille => ({ type: 'AXE', label: axe.nom, axe: axe.id, rang })),
  { type: 'VALEUR', label: 'Valeur' },
  { type: 'VALEUR', label: 'Variation' },
  ...(hasObjectif
    ? [
        { type: 'VALEUR', label: 'Objectif' } as const,
        { type: 'VALEUR', label: 'Taux de progression' } as const,
      ]
    : []),
]

const cellOf = ({ text, alignRight }: { text: string; alignRight: boolean }): CelluleGrille => ({
  text,
  identifiant: null,
  tone: text === EMPTY_TEXT ? 'MUTED' : 'DEFAULT',
  marker: null,
  alignRight,
  isEditable: false,
})

const textCellOf = (text: string): CelluleGrille => cellOf({ text, alignRight: false })

const numberCellOf = (text: string | null): CelluleGrille =>
  cellOf({ text: text ?? EMPTY_TEXT, alignRight: true })

const EMPTY_CELL: CelluleGrille = { ...cellOf({ text: '', alignRight: false }), tone: 'DEFAULT' }

type EvolutionRow = { monthKey: string; cellules: CelluleGrille[] }

const buildSerieRows = ({
  serie,
  monthly,
  axes,
  range,
  unite,
  hasObjectif,
}: {
  serie: EvolutionSerie
  monthly: MonthlySeries
  axes: ReadonlyArray<AxeWithModalites>
  range: MonthRange
  unite: UniteIndicateurApiModel | null
  hasObjectif: boolean
}): EvolutionRow[] => {
  const formatValue = (value: number | null | undefined): string | null =>
    value === null || value === undefined ? null : formatNumberFr(value, unite)
  const modaliteLabels = modaliteLabelsOf({ axes, selection: serie.selection })

  // La variation se calcule depuis la valeur précédente connue, pas depuis le mois d'avant :
  // un indicateur annuel a onze mois vides entre deux valeurs.
  return monthly.months.flatMap((month, index): EvolutionRow[] => {
    const valeur = monthly.values[index]
    if (valeur === null || valeur === undefined) return []
    if (!isMonthInRange({ month, range })) return []
    const previous = monthly.values.slice(0, index).findLast((value) => value !== null)
    const variation =
      previous === null || previous === undefined
        ? null
        : formatDifferenceFr(valeur - previous, unite)
    const taux = monthly.tauxProgression[index]
    const tauxText = taux === null || taux === undefined ? null : `${formatNumberFr(taux)} %`
    return [
      {
        monthKey: month.key,
        cellules: [
          textCellOf(formatMonthYearNumericFr(month.bucket)),
          ...modaliteLabels.map(textCellOf),
          numberCellOf(formatValue(valeur)),
          numberCellOf(variation),
          ...(hasObjectif
            ? [numberCellOf(formatValue(monthly.valeursCible[index])), numberCellOf(tauxText)]
            : []),
        ],
      },
    ]
  })
}

// Du mois le plus récent au plus ancien ; les combinaisons d'un même mois gardent l'ordre
// des séries (le tri est stable). Sans aucune valeur, pas de lignes vides : la grille
// affiche son message.
export const buildEvolutionLignes = ({
  series,
  axes,
  range,
  unite,
  hasObjectif,
  nombreColonnes,
}: {
  series: ReadonlyArray<{ serie: EvolutionSerie; monthly: MonthlySeries }>
  /** Axes qui ont une colonne : la modalité de chaque ligne y est écrite. */
  axes: ReadonlyArray<AxeWithModalites>
  /** Période affichée : la variation se calcule quand même depuis une valeur antérieure. */
  range: MonthRange
  unite: UniteIndicateurApiModel | null
  hasObjectif: boolean
  nombreColonnes: number
}): LigneGrille[] => {
  const rows = series
    .flatMap(({ serie, monthly }) =>
      buildSerieRows({ serie, monthly, axes, range, unite, hasObjectif }),
    )
    .toSorted((a, b) => b.monthKey.localeCompare(a.monthKey))
  if (rows.length === 0) return []
  const fillers = Array.from({ length: Math.max(0, MIN_EVOLUTION_LIGNES - rows.length) }, () =>
    Array.from({ length: nombreColonnes }, () => EMPTY_CELL),
  )
  return [...rows.map((row) => row.cellules), ...fillers].map((cellules, index) => ({
    index,
    numero: index + 1,
    cellules,
  }))
}
