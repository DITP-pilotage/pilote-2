import { type UniteIndicateurApiModel } from '@pilote/kpilote-shared/indicateur'

import { type Month, type MonthlySeries } from '@/components/indicateurs/MonthlySeries'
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

// L'unité, une seule fois, au-dessus des graduations.
export const buildUniteTitle = ({
  unite,
  top,
}: {
  unite: UniteIndicateurApiModel | null
  top: number
}) => (unite?.abbreviation ? { text: unite.abbreviation, left: 8, top } : undefined)

const SLIDER_HEIGHT = 4
const SLIDER_HANDLE_SIZE = 12

// Curseur de zoom affiné : un trait fin et deux poignées rondes, sans miniature des
// données ni cadre. La molette et le glisser dans le graphique zooment aussi.
export const buildMonthZoom = ({
  defaultWindow,
  tokens,
}: {
  defaultWindow: MonthlySeries['defaultWindow']
  tokens: ChartTokens
}) => {
  const range = { startValue: defaultWindow.startIndex, endValue: defaultWindow.endIndex }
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

// Place du curseur sous l'axe des mois.
export const GRID_BOTTOM = { withSlider: 56, withoutSlider: 28 } as const
