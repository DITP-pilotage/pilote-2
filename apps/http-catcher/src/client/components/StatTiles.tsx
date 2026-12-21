import { useQuery } from '@tanstack/react-query'

import { StatTile } from '@/client/components/StatTile'
import { type ChartTokens, getChartTheme, readToken } from '@/client/lib/charts/chartTheme'
import { buildStatTiles, type StatTileColor } from '@/client/lib/statTiles'
import { statsQueryOptions } from '@/client/queries/stats'
import type { StatsWindow } from '@/shared/stats'

const colorOf = ({ color, tokens }: { color: StatTileColor; tokens: ChartTokens }): string => {
  switch (color) {
    case 'primary':
      return tokens.primary
    case 'series-1':
      return tokens.series[0] ?? tokens.primary
    case 'series-2':
      return tokens.series[1] ?? tokens.primary
    case 'error':
      return readToken('--color-error')
  }
}

export function StatTiles({
  source,
  timeWindow,
}: {
  source: string | undefined
  timeWindow: StatsWindow
}) {
  const { data: stats } = useQuery(statsQueryOptions({ source, timeWindow }))
  const { tokens } = getChartTheme()

  return (
    <div className="grid grid-cols-2 gap-4 lg:grid-cols-4">
      {buildStatTiles(stats).map((tile) => (
        <StatTile
          key={tile.key}
          label={tile.label}
          value={tile.value}
          hint={tile.hint}
          sparkline={tile.sparkline}
          color={colorOf({ color: tile.color, tokens })}
          tone={tile.tone}
        />
      ))}
    </div>
  )
}
