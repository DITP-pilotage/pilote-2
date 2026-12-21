import { useQuery } from '@tanstack/react-query'
import ReactECharts from 'echarts-for-react'
import { z } from 'zod'

import { Panel } from '@/client/components/Panel'
import { getChartTheme } from '@/client/lib/charts/chartTheme'
import { buildThroughputOption } from '@/client/lib/charts/throughputOption'
import type { TimeRange } from '@/client/lib/requestFilters'
import { bucketRangeOf } from '@/client/lib/time'
import { statsQueryOptions } from '@/client/queries/stats'
import type { StatsWindow } from '@/shared/stats'

const CHART_STYLE = { height: 260 }

const BUCKET_LABEL_BY_WINDOW: Record<StatsWindow, string> = {
  '5m': '5 secondes',
  '30m': '30 secondes',
  '1h': '1 minute',
  '24h': '15 minutes',
}

const clickedBarSchema = z.object({ dataIndex: z.number().int() })

export function ThroughputChart({
  source,
  timeWindow,
  selectedRange,
  onSelectRange,
}: {
  source: string | undefined
  timeWindow: StatsWindow
  selectedRange: TimeRange | null
  /** `null` : la tranche sélectionnée vient d'être cliquée de nouveau. */
  onSelectRange: (range: TimeRange | null) => void
}) {
  const { data: stats } = useQuery(statsQueryOptions({ source, timeWindow }))
  const { tokens, theme } = getChartTheme()

  const onBarClick = (params: unknown): void => {
    if (stats === undefined) return
    const dataIndex = clickedBarSchema.safeParse(params).data?.dataIndex
    if (dataIndex === undefined) return
    const bucket = stats.buckets[dataIndex]
    if (bucket === undefined) return

    const range = bucketRangeOf({ start: bucket.start, bucketSeconds: stats.bucketSeconds })
    onSelectRange(selectedRange?.from === range.from ? null : range)
  }

  return (
    <Panel
      title="Débit"
      hint={`Une barre couvre ${BUCKET_LABEL_BY_WINDOW[timeWindow]}. Cliquez une barre pour lister ses requêtes.`}
    >
      {stats === undefined ? (
        <div style={CHART_STYLE} />
      ) : (
        <ReactECharts
          option={buildThroughputOption({ stats, tokens, selectedRange })}
          theme={theme}
          style={CHART_STYLE}
          onEvents={{ click: onBarClick }}
        />
      )}
      {stats?.truncated === true ? (
        <p className="mt-2 text-ui text-warning">
          La fenêtre dépasse 100 000 requêtes : les chiffres portent sur les plus récentes.
        </p>
      ) : null}
    </Panel>
  )
}
