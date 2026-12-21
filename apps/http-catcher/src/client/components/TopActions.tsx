import { useQuery } from '@tanstack/react-query'

import { Panel } from '@/client/components/Panel'
import { RankedBars } from '@/client/components/RankedBars'
import type { ActionFilter } from '@/client/lib/requestFilters'
import { statsQueryOptions } from '@/client/queries/stats'
import type { StatsWindow } from '@/shared/stats'

const keyOf = ({ category, action }: ActionFilter): string => `${category} · ${action}`

export function TopActions({
  source,
  timeWindow,
  selectedAction,
  onSelectAction,
}: {
  source: string | undefined
  timeWindow: StatsWindow
  selectedAction: ActionFilter | null
  /** `null` : l'action sélectionnée vient d'être cliquée de nouveau. */
  onSelectAction: (action: ActionFilter | null) => void
}) {
  const { data: stats } = useQuery(statsQueryOptions({ source, timeWindow }))
  const topActions = stats?.topActions ?? []
  const selectedKey = selectedAction === null ? null : keyOf(selectedAction)

  const onSelect = (key: string): void => {
    const entry = topActions.find((candidate) => keyOf(candidate) === key)
    if (entry === undefined) return
    onSelectAction(key === selectedKey ? null : { category: entry.category, action: entry.action })
  }

  return (
    <Panel title="Événements les plus fréquents" hint="Catégorie · action">
      <RankedBars
        items={topActions.map((entry) => ({
          key: keyOf(entry),
          label: keyOf(entry),
          count: entry.count,
          isSelected: keyOf(entry) === selectedKey,
        }))}
        emptyLabel="Aucun événement sur la fenêtre."
        onSelect={onSelect}
      />
    </Panel>
  )
}
