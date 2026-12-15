import { type UniteIndicateurApiModel } from '@pilote/kpilote-shared/indicateur'
import { useSuspenseQueries } from '@tanstack/react-query'
import { format } from 'echarts/core'
import ReactECharts from 'echarts-for-react'
import { useMemo } from 'react'

import { type EvolutionPeriod, resolvePeriodRange } from '@/components/indicateurs/evolutionPeriod'
import {
  buildMonthAxis,
  buildMonthZoom,
  buildMonthZoomEvents,
  buildUniteTitle,
  buildValueAxis,
  CHART_LEGEND,
  EVOLUTION_CHART_HEIGHT,
  GRID_BOTTOM,
  GRID_TOP,
} from '@/components/indicateurs/monthlyChartOptions'
import {
  buildMonthlySeries,
  monthBoundsOf,
  type MonthRange,
} from '@/components/indicateurs/MonthlySeries'
import { type ChartTokens, getChartTheme } from '@/lib/charts/chartTheme'
import { formatDifferenceFr, formatNumberFr } from '@/lib/format'
import {
  indicateurTauxProgressionQueryOptions,
  indicateurValeursQueryOptions,
} from '@/queries/indicateurs'

const SERIES_VALEUR = 'Valeur d’avancement'
const SERIES_CIBLE = 'Valeur cible'

// Sur une modalité, la courbe dit laquelle : « Valeur d’avancement (Orange) ».
const valeurSeriesNameOf = ({
  modalites,
  legend,
}: {
  modalites: ReadonlyArray<string>
  legend: string | null
}): string => (modalites.length > 0 && legend ? `${SERIES_VALEUR} (${legend})` : SERIES_VALEUR)

type IndicateurValeursChartProps = {
  indicateurId: string
  individuId: string
  unite: UniteIndicateurApiModel | null
  modalites?: ReadonlyArray<string>
  /** Indicateur à axes : nom de la sélection (« Ensemble », « Orange »…). */
  legend?: string | null
  period: EvolutionPeriod
  /** Plage choisie au curseur ou à la molette. */
  onPeriodChange: (range: MonthRange) => void
}

export type AxisTooltipParam = {
  seriesName?: string
  value?: unknown
  dataIndex?: number
  axisValueLabel?: string
  marker?: string
}

// Construit le HTML du tooltip ECharts au survol d'un point :
// - en-tête : libellé complet du mois (l'axe, lui, n'écrit l'année que là où elle change) ;
// - une ligne par série affichée (valeur d'avancement, valeur cible) avec son marqueur coloré ;
// - ligne supplémentaire pour le taux de progression résolu sur le bucket
//   courant, uniquement si un taux est applicable.
export const renderTooltip = ({
  params,
  labels,
  valeursByIndex,
  tauxByIndex,
  unite,
}: {
  params: ReadonlyArray<AxisTooltipParam>
  labels: ReadonlyArray<string>
  valeursByIndex: ReadonlyArray<number | null>
  tauxByIndex: ReadonlyArray<number | null>
  unite: UniteIndicateurApiModel | null
}): string => {
  const head = params[0]
  if (!head) return ''
  const dataIndex = head.dataIndex ?? 0
  const monthLabel = labels[dataIndex] ?? head.axisValueLabel ?? ''
  const lines = params.map((p) => {
    const marker = p.marker ?? ''
    const name = format.encodeHTML(p.seriesName ?? '')
    const value = typeof p.value === 'number' ? formatNumberFr(p.value, unite) : '-'
    return `${marker}${name} : <strong>${value}</strong>`
  })
  const valeur = valeursByIndex[dataIndex]
  const valeurPrecedente = dataIndex > 0 ? valeursByIndex[dataIndex - 1] : null
  if (
    valeur !== null &&
    valeur !== undefined &&
    valeurPrecedente !== null &&
    valeurPrecedente !== undefined
  ) {
    lines.push(`Variation : <strong>${formatDifferenceFr(valeur - valeurPrecedente)}</strong>`)
  }
  const taux = tauxByIndex[dataIndex]
  if (taux !== null && taux !== undefined) {
    lines.push(`Taux de progression : <strong>${formatNumberFr(taux)} %</strong>`)
  }
  return `${monthLabel}<br/>${lines.join('<br/>')}`
}

type LabelSide = 'top' | 'bottom'

// Seules la première et la dernière valeur sont étiquetées sur le tracé, la dernière en
// gras : un nombre sur chaque point noierait la courbe, et l'infobulle donne les autres.
const buildValeurData = ({
  values,
  labelSide,
  tokens,
}: {
  values: ReadonlyArray<number | null>
  labelSide: LabelSide
  tokens: ChartTokens
}) => {
  const firstIndex = values.findIndex((value) => value !== null)
  const lastIndex = values.findLastIndex((value) => value !== null)
  const first = values[firstIndex] ?? null
  const last = values[lastIndex] ?? null
  // La première étiquette se pose du côté où la courbe ne passe pas : dessous quand la
  // valeur monte ensuite, dessus quand elle descend.
  const firstLabelSide: LabelSide =
    first !== null && last !== null && last < first ? 'top' : 'bottom'
  return values.map((value, index) => {
    if (value === null) return value
    if (index === lastIndex) {
      return {
        value,
        symbolSize: 10,
        itemStyle: { borderColor: tokens.surface, borderWidth: 2 },
        label: {
          show: true,
          position: labelSide,
          align: 'right',
          distance: 8,
          color: tokens.text,
          fontSize: 13,
          fontWeight: 'bold',
          formatter: formatNumberFr(value),
        },
      }
    }
    if (index === firstIndex) {
      return {
        value,
        label: {
          show: true,
          position: firstLabelSide,
          align: 'left',
          distance: 8,
          color: tokens.textMuted,
          fontSize: 12,
          formatter: formatNumberFr(value),
        },
      }
    }
    return value
  })
}

// Comme la valeur, la cible est chiffrée sur son tracé, à son dernier point. La légende
// la nomme.
const buildObjectifLabel = ({
  valeursCible,
  labelSide,
  tokens,
}: {
  valeursCible: ReadonlyArray<number | null>
  labelSide: LabelSide
  tokens: ChartTokens
}) => {
  const lastIndex = valeursCible.findLastIndex((value) => value !== null)
  const last = valeursCible[lastIndex]
  if (last === null || last === undefined) return undefined
  return {
    silent: true,
    symbol: 'circle',
    symbolSize: 1,
    label: {
      show: true,
      position: labelSide,
      align: 'right',
      distance: 6,
      color: tokens.textMuted,
      fontSize: 12,
      formatter: formatNumberFr(last),
    },
    data: [{ coord: [lastIndex, last] }],
  }
}

// Les deux étiquettes se posent de part et d'autre de leurs tracés : la valeur au-dessus
// quand elle dépasse l'objectif, au-dessous sinon, et l'objectif de l'autre côté.
const valeurLabelSideOf = ({
  values,
  valeursCible,
}: {
  values: ReadonlyArray<number | null>
  valeursCible: ReadonlyArray<number | null>
}): LabelSide => {
  const lastValue = values.findLast((value) => value !== null)
  const lastCible = valeursCible.findLast((value) => value !== null)
  if (lastValue === null || lastValue === undefined) return 'top'
  if (lastCible === null || lastCible === undefined) return 'top'
  return lastValue >= lastCible ? 'top' : 'bottom'
}

const OPPOSITE_SIDE: Record<LabelSide, LabelSide> = { top: 'bottom', bottom: 'top' }

export function IndicateurValeursChart({
  indicateurId,
  individuId,
  unite,
  modalites = [],
  legend = null,
  period,
  onPeriodChange,
}: IndicateurValeursChartProps) {
  // useSuspenseQueries pour lancer les 2 requêtes en parallèle (pas de waterfall).
  const [{ data: valeurs }, { data: taux }] = useSuspenseQueries({
    queries: [
      indicateurValeursQueryOptions(indicateurId, individuId, modalites),
      indicateurTauxProgressionQueryOptions(indicateurId, individuId),
    ],
  })

  const series = useMemo(
    () =>
      buildMonthlySeries({
        valeurs: valeurs.items,
        // L'objectif et le taux portent sur « Tous » : on ne les trace pas pour une modalité.
        tauxProgression: modalites.length > 0 ? [] : taux.items,
        range: resolvePeriodRange({ period, bounds: monthBoundsOf(valeurs.items) }),
      }),
    [valeurs.items, taux.items, modalites.length, period],
  )

  const { theme, tokens } = getChartTheme()
  const monthAxis = buildMonthAxis(series.months)
  // Le curseur règle une période personnalisée : il reste là même quand la période
  // couvre tout l'historique.
  const showSlider = series.months.length > 1
  const hasObjectif = series.valeursCible.some((value) => value !== null)
  const valeurLabelSide = valeurLabelSideOf(series)

  const option = {
    title: buildUniteTitle(unite),
    grid: {
      top: GRID_TOP,
      right: 24,
      bottom: showSlider ? GRID_BOTTOM.withSlider : GRID_BOTTOM.withoutSlider,
      left: 56,
    },
    legend: CHART_LEGEND,
    tooltip: {
      trigger: 'axis',
      formatter: (params: ReadonlyArray<AxisTooltipParam>) =>
        renderTooltip({
          params,
          labels: monthAxis.data,
          valeursByIndex: series.values,
          tauxByIndex: series.tauxProgression,
          unite,
        }),
    },
    xAxis: monthAxis,
    yAxis: buildValueAxis(),
    dataZoom: showSlider ? buildMonthZoom({ zoom: series.zoom, tokens }) : undefined,
    series: [
      {
        name: valeurSeriesNameOf({ modalites, legend }),
        type: 'line',
        showSymbol: true,
        connectNulls: true,
        // La valeur suivie est la seule série en bleu France.
        lineStyle: { color: tokens.primary },
        itemStyle: { color: tokens.primary },
        data: buildValeurData({ values: series.values, labelSide: valeurLabelSide, tokens }),
      },
      ...(hasObjectif
        ? [
            {
              name: SERIES_CIBLE,
              type: 'line',
              showSymbol: false,
              connectNulls: true,
              lineStyle: { type: 'dashed', width: 1, color: tokens.textSubtle },
              itemStyle: { color: tokens.textSubtle },
              data: series.valeursCible,
              markPoint: buildObjectifLabel({
                valeursCible: series.valeursCible,
                labelSide: OPPOSITE_SIDE[valeurLabelSide],
                tokens,
              }),
            },
          ]
        : []),
    ],
  }

  return (
    <ReactECharts
      option={option}
      theme={theme}
      style={{ height: EVOLUTION_CHART_HEIGHT }}
      // Fusionner plutôt que remplacer : un rendu pendant le glisser du curseur ne le
      // recrée pas. Les séries, elles, sont remplacées (l'objectif peut disparaître).
      replaceMerge={['series']}
      onEvents={buildMonthZoomEvents({ months: series.months, onRangeChange: onPeriodChange })}
    />
  )
}
