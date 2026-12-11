import { type UniteIndicateurApiModel } from '@pilote/kpilote-shared/indicateur'
import { CornerDownRight } from 'lucide-react'

import {
  ENSEMBLE_SERIE_KEY,
  type EvolutionDecomposition,
  type EvolutionSerie,
} from '@/components/indicateurs/evolutionSeries'
import { type MonthlySeries } from '@/components/indicateurs/MonthlySeries'
import { type AxeWithModalites, type SelectionModalites } from '@/lib/axes/selection'
import { formatDifferenceFr, formatMonthYearNumericFr, formatNumberFr } from '@/lib/format'
import {
  type CelluleGrille,
  type CelluleMarker,
  type ColonneGrille,
  type LigneGrille,
} from '@/lib/grilleValeurs'

// Le tableau d'évolution reprend les séries du graphique : une ligne par mois et par
// combinaison qui a une valeur, du mois le plus récent au plus ancien, sur tout
// l'historique (le tableau se parcourt, il n'a pas de période).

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

const NESTED_MARKER: CelluleMarker = {
  icon: CornerDownRight,
  label: "Modalité de l'ensemble",
  isSubtle: true,
}

/**
 * Place d'une ligne quand l'ensemble s'affiche avec ses modalités : la ligne de l'ensemble
 * en gras, celles de ses modalités en dessous, sans le mois qu'elle porte déjà.
 */
type RowRole = 'ENSEMBLE' | 'NESTED' | 'PLAIN'

// Le gras ne s'applique qu'aux valeurs : un « - » reste discret.
const emphasize = (cellule: CelluleGrille): CelluleGrille =>
  cellule.tone === 'DEFAULT' ? { ...cellule, tone: 'STRONG' } : cellule

const buildCellules = ({
  role,
  monthLabel,
  modaliteLabels,
  valeurs,
}: {
  role: RowRole
  monthLabel: string
  modaliteLabels: ReadonlyArray<string>
  /** Valeur, variation, puis objectif et taux s'il y a une cible. */
  valeurs: ReadonlyArray<string | null>
}): CelluleGrille[] => {
  const numberCells = valeurs.map(numberCellOf)
  if (role === 'NESTED') {
    const [first, ...others] = modaliteLabels.map(textCellOf)
    const nestedFirst = first ? [{ ...first, marker: NESTED_MARKER }] : []
    return [EMPTY_CELL, ...nestedFirst, ...others, ...numberCells]
  }
  const cellules = [textCellOf(monthLabel), ...modaliteLabels.map(textCellOf), ...numberCells]
  return role === 'ENSEMBLE' ? cellules.map(emphasize) : cellules
}

type EvolutionRow = { monthKey: string; serie: EvolutionSerie; cellules: CelluleGrille[] }

const buildSerieRows = ({
  serie,
  monthly,
  axes,
  unite,
  hasObjectif,
  roleOf,
}: {
  serie: EvolutionSerie
  monthly: MonthlySeries
  axes: ReadonlyArray<AxeWithModalites>
  unite: UniteIndicateurApiModel | null
  hasObjectif: boolean
  roleOf: (monthKey: string) => RowRole
}): EvolutionRow[] => {
  const formatValue = (value: number | null | undefined): string | null =>
    value === null || value === undefined ? null : formatNumberFr(value, unite)
  const modaliteLabels = modaliteLabelsOf({ axes, selection: serie.selection })

  // La variation se calcule depuis la valeur précédente connue, pas depuis le mois d'avant :
  // un indicateur annuel a onze mois vides entre deux valeurs.
  return monthly.months.flatMap((month, index): EvolutionRow[] => {
    const valeur = monthly.values[index]
    if (valeur === null || valeur === undefined) return []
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
        serie,
        cellules: buildCellules({
          role: roleOf(month.key),
          monthLabel: formatMonthYearNumericFr(month.bucket),
          modaliteLabels,
          valeurs: [
            formatValue(valeur),
            variation,
            ...(hasObjectif ? [formatValue(monthly.valeursCible[index]), tauxText] : []),
          ],
        }),
      },
    ]
  })
}

const monthKeysWithValue = (monthly: MonthlySeries): ReadonlySet<string> =>
  new Set(
    monthly.months.flatMap((month, index) => {
      const valeur = monthly.values[index]
      return valeur === null || valeur === undefined ? [] : [month.key]
    }),
  )

// Une modalité ne se range sous l'ensemble que le mois où l'ensemble a une ligne : sans
// elle, sa ligne garde son mois.
const buildRoleOf = (
  series: ReadonlyArray<{ serie: EvolutionSerie; monthly: MonthlySeries }>,
): ((serie: EvolutionSerie) => (monthKey: string) => RowRole) => {
  const ensemble = series.find(({ serie }) => serie.key === ENSEMBLE_SERIE_KEY)
  const hasModalites = series.some(({ serie }) => serie.key !== ENSEMBLE_SERIE_KEY)
  if (!ensemble || !hasModalites) return () => () => 'PLAIN'
  const ensembleMonthKeys = monthKeysWithValue(ensemble.monthly)
  return (serie) => (monthKey) => {
    if (serie.key === ENSEMBLE_SERIE_KEY) return 'ENSEMBLE'
    return ensembleMonthKeys.has(monthKey) ? 'NESTED' : 'PLAIN'
  }
}

// Du mois le plus récent au plus ancien ; les combinaisons d'un même mois gardent l'ordre
// des séries (le tri est stable), l'ensemble en tête. Sans aucune valeur, pas de lignes
// vides : la grille affiche son message.
export const buildEvolutionLignes = ({
  series,
  axes,
  unite,
  hasObjectif,
  nombreColonnes,
}: {
  series: ReadonlyArray<{ serie: EvolutionSerie; monthly: MonthlySeries }>
  /** Axes qui ont une colonne : la modalité de chaque ligne y est écrite. */
  axes: ReadonlyArray<AxeWithModalites>
  unite: UniteIndicateurApiModel | null
  hasObjectif: boolean
  nombreColonnes: number
}): LigneGrille[] => {
  const roleOf = buildRoleOf(series)
  const rows = series
    .flatMap(({ serie, monthly }) =>
      buildSerieRows({ serie, monthly, axes, unite, hasObjectif, roleOf: roleOf(serie) }),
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
