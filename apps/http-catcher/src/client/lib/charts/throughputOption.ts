import type { ChartTokens } from '@/client/lib/charts/chartTheme'
import type { TimeRange } from '@/client/lib/requestFilters'
import { formatBucketTime } from '@/client/lib/time'
import type { Stats, StatsBucket } from '@/shared/stats'

type SeriesField = 'events' | 'pageViews' | 'others'

// L'ordre est celui des teintes du thème : une série garde sa couleur d'un graphique à l'autre.
export const THROUGHPUT_SERIES: ReadonlyArray<{ field: SeriesField; label: string }> = [
  { field: 'events', label: 'Événements' },
  { field: 'pageViews', label: 'Pages vues' },
  { field: 'others', label: 'Autres requêtes' },
]

const STACK = 'requests'
const DIMMED_OPACITY = 0.3
const TRANSITION_MS = 300

/**
 * Débit de la fenêtre : une barre par tranche, empilée par type de requête. Quand une tranche
 * est sélectionnée, les autres s'estompent.
 */
export const buildThroughputOption = ({
  stats,
  tokens,
  selectedRange,
}: {
  stats: Stats
  tokens: ChartTokens
  selectedRange: TimeRange | null
}) => {
  const opacityOf = (bucket: StatsBucket): number => {
    if (selectedRange === null) return 1
    return bucket.start === selectedRange.from ? 1 : DIMMED_OPACITY
  }

  return {
    animationDuration: TRANSITION_MS,
    animationDurationUpdate: TRANSITION_MS,
    grid: { top: 36, right: 16, bottom: 28, left: 40 },
    legend: { top: 0, right: 0 },
    tooltip: { trigger: 'axis', axisPointer: { type: 'shadow' } },
    xAxis: {
      type: 'category',
      data: stats.buckets.map((bucket) =>
        formatBucketTime({ isoDate: bucket.start, bucketSeconds: stats.bucketSeconds }),
      ),
    },
    // Des requêtes se comptent : pas de graduation à 0,5.
    yAxis: { type: 'value', minInterval: 1 },
    series: THROUGHPUT_SERIES.map(({ field, label }, index) => ({
      name: label,
      type: 'bar',
      stack: STACK,
      barMaxWidth: 18,
      cursor: 'pointer',
      itemStyle: { color: tokens.series[index] },
      emphasis: { disabled: true },
      data: stats.buckets.map((bucket) => ({
        value: bucket[field],
        itemStyle: { opacity: opacityOf(bucket) },
      })),
    })),
  }
}
