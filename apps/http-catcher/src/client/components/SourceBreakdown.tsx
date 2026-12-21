import { useQuery } from '@tanstack/react-query'

import { Panel } from '@/client/components/Panel'
import { RankedBars } from '@/client/components/RankedBars'
import { statsQueryOptions } from '@/client/queries/stats'
import type { StatsWindow } from '@/shared/stats'

export function SourceBreakdown({
  source,
  timeWindow,
  onSelectSource,
}: {
  source: string | undefined
  timeWindow: StatsWindow
  /** `undefined` : la source filtrée vient d'être cliquée de nouveau. */
  onSelectSource: (source: string | undefined) => void
}) {
  // Toutes sources, même sous un filtre : le classement sert à passer de l'une à l'autre.
  const { data: stats } = useQuery(statsQueryOptions({ source: undefined, timeWindow }))

  return (
    <Panel title="Sources" hint="Requêtes par source">
      <RankedBars
        items={(stats?.sources ?? []).map((entry) => ({
          key: entry.source,
          label: entry.source,
          count: entry.count,
          isSelected: entry.source === source,
        }))}
        emptyLabel="Aucune requête sur la fenêtre."
        onSelect={(key) => onSelectSource(key === source ? undefined : key)}
      />
    </Panel>
  )
}
