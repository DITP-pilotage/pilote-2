import { type UniteIndicateurApiModel } from '@pilote/kpilote-shared/indicateur'

import { type Month } from '@/components/indicateurs/MonthlySeries'
import { formatMonthShortFr, formatMonthYearShortFr, formatNumberFr } from '@/lib/format'

// Options ECharts communes aux graphiques mensuels de la fiche (courbe simple et courbe
// décomposée par axe) : axe des mois, axe des valeurs, unité, légende.

// Chaque mois a son repère tant qu'ils tiennent tous (« 6 mois » en compte sept). Au-delà,
// un sur trois : treize mois se lisent en cinq repères.
const MAX_MONTHS_ALL_LABELLED = 7
const monthLabelStepOf = (months: ReadonlyArray<Month>): number =>
  months.length <= MAX_MONTHS_ALL_LABELLED ? 1 : 3

// L'année ne s'écrit que sur le premier repère et là où elle change :
// « janv. 24, avr., juil., oct., janv. 25 ».
export const buildMonthAxisLabels = (months: ReadonlyArray<Month>): string[] => {
  const step = monthLabelStepOf(months)
  return months.map((month, index) => {
    const previousShown = months[index - step]
    const startsYear = !previousShown || previousShown.bucket.year !== month.bucket.year
    return startsYear ? formatMonthYearShortFr(month.bucket) : formatMonthShortFr(month.bucket)
  })
}

export const buildMonthAxis = (months: ReadonlyArray<Month>) => {
  // Libellés complets (« avr. 24 ») : ce sont eux que l'infobulle affiche.
  const fullLabels = months.map((month) => formatMonthYearShortFr(month.bucket))
  const axisLabels = buildMonthAxisLabels(months)
  // Le repère se retrouve par son libellé complet : ECharts ne donne que lui au formateur.
  const axisLabelByFullLabel: Record<string, string | undefined> = Object.fromEntries(
    fullLabels.map((label, index) => [label, axisLabels[index]]),
  )
  return {
    type: 'category',
    data: fullLabels,
    boundaryGap: false,
    axisLabel: {
      interval: monthLabelStepOf(months) - 1,
      formatter: (value: string) => axisLabelByFullLabel[value] ?? value,
    },
  }
}

const VALUE_AXIS_SPLITS = 4

// L'axe se resserre sur les données au lieu de partir de zéro : une valeur qui passe de
// 84,38 à 84,72 se lit comme une hausse, pas comme un trait plat. L'unité ne se répète
// pas sur chaque graduation : elle est écrite une fois, par `buildUniteTitle`.
export const buildValueAxis = () => ({
  type: 'value',
  scale: true,
  // Quatre intervalles au plus : assez pour situer une valeur, sans quadriller le tracé.
  splitNumber: VALUE_AXIS_SPLITS,
  axisLabel: { formatter: (value: number) => formatNumberFr(value) },
})

// De haut en bas : la légende, l'unité, le tracé. Les mêmes places sur la courbe simple et
// sur la courbe décomposée, pour que rien ne bouge en passant de l'une à l'autre.
const UNITE_TOP = 30
export const GRID_TOP = 60

// Nomme chaque courbe ; défile sur une ligne quand une décomposition en compte beaucoup.
export const CHART_LEGEND = { top: 0, type: 'scroll' } as const

// L'unité, une seule fois, au-dessus des graduations.
export const buildUniteTitle = (unite: UniteIndicateurApiModel | null) =>
  unite?.abbreviation ? { text: unite.abbreviation, left: 8, top: UNITE_TOP } : undefined

// Hauteur commune des graphiques d'évolution : passer de la courbe simple à la
// décomposition, ou attendre son chargement, ne fait pas bouger la page.
export const EVOLUTION_CHART_HEIGHT = 380

// Place des repères sous l'axe des mois.
export const GRID_BOTTOM = 28
