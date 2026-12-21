import ReactECharts from 'echarts-for-react'

import { buildSparklineOption } from '@/client/lib/charts/sparklineOption'

const FILL_STYLE = { height: '100%', width: '100%' }

export function Sparkline({ values, color }: { values: ReadonlyArray<number>; color: string }) {
  return <ReactECharts option={buildSparklineOption({ values, color })} style={FILL_STYLE} />
}
