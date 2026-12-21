import { FilterChip } from '@/client/components/FilterChip'
import type { ActionFilter, TimeRange } from '@/client/lib/requestFilters'
import { formatTime } from '@/client/lib/time'

/** Filtres posés depuis les graphiques : la liste dit ce qu'elle montre, et un clic les retire. */
export function ActiveFilters({
  action,
  range,
  onClearAction,
  onClearRange,
}: {
  action: ActionFilter | null
  range: TimeRange | null
  onClearAction: () => void
  onClearRange: () => void
}) {
  return (
    <>
      {action === null ? null : (
        <FilterChip label={`${action.category} · ${action.action}`} onClear={onClearAction} />
      )}
      {range === null ? null : (
        <FilterChip
          label={`de ${formatTime(range.from)} à ${formatTime(range.to)}`}
          onClear={onClearRange}
        />
      )}
    </>
  )
}
