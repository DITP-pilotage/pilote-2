import { type UniteIndicateurApiModel } from '@pilote/kpilote-shared/indicateur'
import { useSuspenseQueries } from '@tanstack/react-query'
import { format } from 'echarts/core'
import ReactECharts from 'echarts-for-react'

import {
  type AxisTooltipParam,
  DEFAULT_WINDOW,
} from '@/components/indicateurs/IndicateurValeursChart'
import {
  buildMonthAxis,
  buildMonthZoom,
  buildUniteTitle,
  buildValueAxis,
  GRID_BOTTOM,
} from '@/components/indicateurs/monthlyChartOptions'
import { buildMonthlyMultiSeries } from '@/components/indicateurs/MonthlySeries'
import { type Decomposition } from '@/lib/axes/decomposition'
import { getChartTheme } from '@/lib/charts/chartTheme'
import { formatNumberFr } from '@/lib/format'
import { indicateurValeursQueryOptions } from '@/queries/indicateurs'
import { Text } from '@pilote/kpilote-ui/Typography'

const ENSEMBLE_KEY = 'ensemble'

type IndicateurValeursDecomposeesChartProps = {
  indicateurId: string
  individuId: string
  unite: UniteIndicateurApiModel | null
  /** Sélection courante, tracée en repère quand `showEnsemble`. */
  modalites: ReadonlyArray<string>
  legend: string
  showEnsemble: boolean
  decomposition: Decomposition
  axeNom: string
}

// Avec plusieurs séries, un mois sans valeur est fréquent : on n'affiche que
// les séries qui en ont une.
export const renderDecomposedTooltip = ({
  params,
  labels,
  unite,
}: {
  params: ReadonlyArray<AxisTooltipParam>
  labels: ReadonlyArray<string>
  unite: UniteIndicateurApiModel | null
}): string => {
  const head = params[0]
  if (!head) return ''
  const monthLabel = labels[head.dataIndex ?? 0] ?? head.axisValueLabel ?? ''
  const lines = params.flatMap((param) =>
    typeof param.value === 'number'
      ? [
          `${param.marker ?? ''}${format.encodeHTML(param.seriesName ?? '')} : <strong>${formatNumberFr(param.value, unite)}</strong>`,
        ]
      : [],
  )
  return `${monthLabel}<br/>${lines.join('<br/>')}`
}

export function IndicateurValeursDecomposeesChart(props: IndicateurValeursDecomposeesChartProps) {
  if (props.decomposition.series.length === 0) {
    return (
      <Text tone="muted">
        Pas de modalité plus fine sur l'axe « {props.axeNom} » pour la sélection courante.
      </Text>
    )
  }
  return <DecomposedChart {...props} />
}

function DecomposedChart({
  indicateurId,
  individuId,
  unite,
  modalites,
  legend,
  showEnsemble,
  decomposition,
  axeNom,
}: IndicateurValeursDecomposeesChartProps) {
  // Une lecture par modalité, la même que celle du sélecteur : le cache est partagé.
  // L'ensemble est la lecture du graphique simple, déjà chargée par la fiche.
  const [ensemble, ...results] = useSuspenseQueries({
    queries: [
      indicateurValeursQueryOptions(indicateurId, individuId, modalites),
      ...decomposition.series.map((serie) =>
        indicateurValeursQueryOptions(indicateurId, individuId, serie.modalites),
      ),
    ],
  })

  const multi = buildMonthlyMultiSeries({
    series: [
      ...(showEnsemble
        ? [{ key: ENSEMBLE_KEY, name: legend, valeurs: ensemble?.data.items ?? [] }]
        : []),
      ...decomposition.series.map((serie, index) => ({
        key: serie.modalite.id,
        name: serie.modalite.nom,
        valeurs: results[index]?.data.items ?? [],
      })),
    ],
    windowSize: DEFAULT_WINDOW,
  })
  const modaliteSeries = multi.series.filter((serie) => serie.key !== ENSEMBLE_KEY)

  if (modaliteSeries.length === 0) {
    return (
      <Text tone="muted">
        Aucune valeur par modalité de l'axe « {axeNom} » pour la sélection courante.
      </Text>
    )
  }

  const { theme, tokens } = getChartTheme()
  const monthAxis = buildMonthAxis(multi.months)
  const showSlider = multi.months.length > DEFAULT_WINDOW

  // La teinte suit la modalité, pas son rang d'affichage : masquer l'ensemble ou une
  // modalité sans valeur ne repeint pas les autres. L'ensemble est un repère : en
  // pointillé et en noir, il ne prend pas de teinte aux modalités.
  const colorByKey: Record<string, string | undefined> = Object.fromEntries(
    decomposition.series.map((serie, index) => [serie.modalite.id, tokens.series[index]]),
  )
  const styleOf = (key: string) => {
    if (key === ENSEMBLE_KEY) {
      return {
        lineStyle: { type: 'dashed', color: tokens.text },
        itemStyle: { color: tokens.text },
      }
    }
    const color = colorByKey[key] ?? tokens.textMuted
    return { lineStyle: { color }, itemStyle: { color } }
  }

  const option = {
    title: buildUniteTitle({ unite, top: 30 }),
    grid: {
      top: 60,
      right: 24,
      bottom: showSlider ? GRID_BOTTOM.withSlider : GRID_BOTTOM.withoutSlider,
      left: 56,
    },
    legend: { top: 0, type: 'scroll' },
    tooltip: {
      trigger: 'axis',
      formatter: (params: ReadonlyArray<AxisTooltipParam>) =>
        renderDecomposedTooltip({ params, labels: monthAxis.data, unite }),
    },
    xAxis: monthAxis,
    yAxis: buildValueAxis(),
    dataZoom: showSlider
      ? buildMonthZoom({ defaultWindow: multi.defaultWindow, tokens })
      : undefined,
    series: multi.series.map((serie) => ({
      name: serie.name,
      type: 'line',
      showSymbol: true,
      connectNulls: true,
      data: serie.values,
      ...styleOf(serie.key),
    })),
  }

  return (
    <div className="space-y-2">
      <ReactECharts option={option} theme={theme} style={{ height: 380 }} notMerge />
      {decomposition.total > decomposition.series.length ? (
        <Text variant="caption">
          {modaliteSeries.length} modalités affichées sur {decomposition.total}.
        </Text>
      ) : null}
    </div>
  )
}
