import { type UniteIndicateurApiModel } from '@pilote/kpilote-shared/indicateur'

import { z } from 'zod'

import { rangeOfZoom } from '@/components/indicateurs/evolutionPeriod'
import { type Month, type MonthRange, type MonthZoom } from '@/components/indicateurs/MonthlySeries'
import { type ChartTokens } from '@/lib/charts/chartTheme'
import { formatMonthShortFr, formatMonthYearShortFr, formatNumberFr } from '@/lib/format'

// Options ECharts communes aux graphiques mensuels de la fiche (courbe simple et courbe
// décomposée par axe) : axe des mois, axe des valeurs, unité, curseur de zoom.

// Deux étiquettes masquées entre deux étiquettes affichées : treize mois se lisent en
// cinq repères au lieu de treize.
const MONTH_LABEL_STEP = 3

// L'année ne s'écrit que sur le premier repère et là où elle change :
// « janv. 24, avr., juil., oct., janv. 25 ».
export const buildMonthAxisLabels = (months: ReadonlyArray<Month>): string[] =>
  months.map((month, index) => {
    const previousShown = months[index - MONTH_LABEL_STEP]
    const startsYear = !previousShown || previousShown.bucket.year !== month.bucket.year
    return startsYear ? formatMonthYearShortFr(month.bucket) : formatMonthShortFr(month.bucket)
  })

export const buildMonthAxis = (months: ReadonlyArray<Month>) => {
  // Libellés complets (« avr. 24 ») : ce sont eux que l'infobulle affiche.
  const fullLabels = months.map((month) => formatMonthYearShortFr(month.bucket))
  const axisLabels = buildMonthAxisLabels(months)
  // Le repère se retrouve par son libellé complet, pas par son rang : sous un zoom,
  // ECharts numérote les repères à partir du premier mois visible.
  const axisLabelByFullLabel: Record<string, string | undefined> = Object.fromEntries(
    fullLabels.map((label, index) => [label, axisLabels[index]]),
  )
  return {
    type: 'category',
    data: fullLabels,
    boundaryGap: false,
    axisLabel: {
      interval: MONTH_LABEL_STEP - 1,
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

const SLIDER_HEIGHT = 4
const SLIDER_HANDLE_SIZE = 12

// Curseur de zoom affiné : un trait fin et deux poignées rondes, sans miniature des
// données ni cadre. La molette et le glisser dans le graphique zooment aussi.
export const buildMonthZoom = ({ zoom, tokens }: { zoom: MonthZoom; tokens: ChartTokens }) => {
  const range = { startValue: zoom.startIndex, endValue: zoom.endIndex }
  return [
    { type: 'inside', ...range },
    {
      type: 'slider',
      ...range,
      height: SLIDER_HEIGHT,
      bottom: 14,
      borderColor: 'transparent',
      borderRadius: SLIDER_HEIGHT / 2,
      backgroundColor: tokens.border,
      fillerColor: tokens.borderStrong,
      showDataShadow: false,
      brushSelect: false,
      moveHandleSize: 0,
      handleIcon: 'circle',
      handleSize: SLIDER_HANDLE_SIZE,
      handleStyle: { color: tokens.surface, borderColor: tokens.textSubtle, borderWidth: 1.5 },
      emphasis: { handleStyle: { borderColor: tokens.textMuted } },
      textStyle: { color: tokens.textSubtle, fontSize: 12 },
    },
  ]
}

const chartZoomSchema = z.object({
  dataZoom: z.array(z.object({ startValue: z.number(), endValue: z.number() })),
})

// Rangs des mois que montre le zoom, lus dans l'option du graphique : l'événement
// `datazoom` d'ECharts ne les donne pas toujours (une molette donne des pourcentages).
export const readMonthZoom = (option: unknown): MonthZoom | null => {
  const zoom = chartZoomSchema.safeParse(option).data?.dataZoom[0]
  return zoom ? { startIndex: zoom.startValue, endIndex: zoom.endValue } : null
}

// Le curseur et la molette règlent la période : la plage choisie remonte à la carte, qui
// la partage avec le tableau et désélectionne le préréglage qui ne correspond plus.
export const buildMonthZoomEvents = ({
  months,
  onRangeChange,
}: {
  months: ReadonlyArray<Month>
  onRangeChange: (range: MonthRange) => void
}) => ({
  datazoom: (_params: unknown, chart: { getOption: () => unknown }) => {
    const zoom = readMonthZoom(chart.getOption())
    const range = zoom ? rangeOfZoom({ months, zoom }) : null
    if (range) onRangeChange(range)
  },
})

// Hauteur commune des graphiques d'évolution : passer de la courbe simple à la
// décomposition, ou attendre son chargement, ne fait pas bouger la page.
export const EVOLUTION_CHART_HEIGHT = 380

// Place du curseur sous l'axe des mois.
export const GRID_BOTTOM = { withSlider: 56, withoutSlider: 28 } as const
