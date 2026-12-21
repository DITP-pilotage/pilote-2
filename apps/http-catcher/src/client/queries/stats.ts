import { keepPreviousData, queryOptions } from '@tanstack/react-query'

import { fetchStats } from '@/client/api/requests'
import type { StatsWindow } from '@/shared/stats'

export const STATS_KEY = 'stats'

// Chiffres de la fenêtre, calculés en base. `useStatsRefresh` décide quand les relire (une
// requête arrive, la fenêtre glisse) : ici, rien ne périme tout seul. Les chiffres de la
// fenêtre quittée restent affichés le temps que ceux de la nouvelle arrivent.
export const statsQueryOptions = ({
  source,
  timeWindow,
}: {
  source: string | undefined
  timeWindow: StatsWindow
}) =>
  queryOptions({
    queryKey: [STATS_KEY, source ?? null, timeWindow] as const,
    queryFn: () => fetchStats({ source, timeWindow }),
    staleTime: Infinity,
    placeholderData: keepPreviousData,
  })
