import { analyticsEvents } from '@pilote/kpilote-shared/analytics/events'
import { type CountIndicateurSituationsQuery } from '@pilote/kpilote-shared/indicateur'
import {
  ALERTES_INDICATEUR,
  hasSituationFilter,
  type SituationFilters,
} from '@pilote/kpilote-shared/situation'
import { useSuspenseQuery } from '@tanstack/react-query'

import { analytics } from '@/analytics/tracker'
import { AlerteToggle } from '@/components/situation-overview/AlerteToggle'
import { ConfianceDistribution } from '@/components/situation-overview/ConfianceDistribution'
import { NO_SITUATION_FILTER, toggleAlerte, toggleConfiance } from '@/lib/situationFilters'
import { situationSummary } from '@/lib/situationSummary'
import { indicateurSituationCountsQueryOptions } from '@/queries/indicateurs'

// Bloc « En un coup d'œil » : la situation des indicateurs lisibles du périmètre,
// dont chaque compteur filtre la liste « Mes indicateurs ».
export function SituationOverview({
  query,
  filters,
  onFiltersChange,
}: {
  query: CountIndicateurSituationsQuery
  filters: SituationFilters
  onFiltersChange: (filters: SituationFilters) => void
}) {
  const { data: counts } = useSuspenseQuery(indicateurSituationCountsQueryOptions(query))
  const titleId = 'situation-overview-title'
  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col gap-3 rounded-lg bg-surface-tinted px-5 pt-3.5 pb-5"
    >
      <div className="flex items-baseline justify-between gap-4">
        <h2 id={titleId} className="text-xs font-bold uppercase tracking-widest text-primary">
          En un coup d’œil
        </h2>
        {/* Toujours affiché, désactivé sans filtre : le bloc ne bouge pas au premier clic. */}
        <button
          type="button"
          disabled={!hasSituationFilter(filters)}
          onClick={() => onFiltersChange(NO_SITUATION_FILTER)}
          className="cursor-pointer text-sm text-primary underline disabled:cursor-default disabled:text-text-muted disabled:no-underline"
        >
          Tout effacer
        </button>
      </div>
      <div className="grid gap-3 md:grid-cols-[auto_minmax(0,1fr)]">
        <ConfianceDistribution
          counts={counts}
          selected={filters.confiances}
          onToggle={(confiance) => {
            analytics.trackEvent(
              analyticsEvents.dashboard.situationToggle({
                filter: confiance,
                selected: !filters.confiances.includes(confiance),
              }),
            )
            onFiltersChange(toggleConfiance({ filters, confiance }))
          }}
        />
        <div className="flex flex-col gap-2 rounded-md border border-border bg-surface px-5 pt-3.5 pb-4">
          <h3 className="text-sm font-bold">À surveiller</h3>
          {/* Les tuiles côte à côte prennent la hauteur de la carte, alignée sur celle de la confiance. */}
          <div className="grid flex-1 gap-2 sm:grid-cols-2">
            {ALERTES_INDICATEUR.map((alerte) => (
              <AlerteToggle
                key={alerte}
                alerte={alerte}
                count={counts.alertes[alerte]}
                indicateurs={counts.alerteIndicateurs[alerte]}
                isSelected={filters.alertes.includes(alerte)}
                onToggle={() => {
                  analytics.trackEvent(
                    analyticsEvents.dashboard.situationToggle({
                      filter: alerte,
                      selected: !filters.alertes.includes(alerte),
                    }),
                  )
                  onFiltersChange(toggleAlerte({ filters, alerte }))
                }}
              />
            ))}
          </div>
        </div>
      </div>
      <p className="text-xs text-text-muted">
        {situationSummary({
          total: counts.total,
          scopeTotal: counts.scopeTotal,
          hasSelection: (query.individus?.length ?? 0) > 0,
        })}
      </p>
    </section>
  )
}
