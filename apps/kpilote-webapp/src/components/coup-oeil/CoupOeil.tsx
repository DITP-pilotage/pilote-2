import { analyticsEvents } from '@pilote/kpilote-shared/analytics/events'
import { type CountIndicateurSituationsQuery } from '@pilote/kpilote-shared/indicateur'
import {
  ALERTES_INDICATEUR,
  hasSituationFilter,
  type SituationFilters,
} from '@pilote/kpilote-shared/situation'
import { pluralize } from '@pilote/kpilote-shared/texte'
import { useSuspenseQuery } from '@tanstack/react-query'

import { analytics } from '@/analytics/tracker'
import { ActiveFilters } from '@/components/coup-oeil/ActiveFilters'
import { AlerteToggle } from '@/components/coup-oeil/AlerteToggle'
import { ConfianceRepartition } from '@/components/coup-oeil/ConfianceRepartition'
import { toggleAlerte, toggleConfiance } from '@/lib/situationFilters'
import { indicateurSituationCountsQueryOptions } from '@/queries/indicateurs'

const NO_FILTER: SituationFilters = { confiances: [], alertes: [] }

// Bloc « En un coup d'œil » : la situation des indicateurs lisibles du périmètre,
// dont chaque compteur filtre la liste « Mes indicateurs ».
export function CoupOeil({
  query,
  filters,
  onFiltersChange,
}: {
  query: CountIndicateurSituationsQuery
  filters: SituationFilters
  onFiltersChange: (filters: SituationFilters) => void
}) {
  const { data: counts } = useSuspenseQuery(indicateurSituationCountsQueryOptions(query))
  const titleId = 'coup-oeil-titre'
  return (
    <section
      aria-labelledby={titleId}
      className="flex flex-col gap-4 rounded-lg bg-surface-tinted p-5"
    >
      <h2 id={titleId} className="text-xs font-bold uppercase tracking-widest text-primary">
        En un coup d’œil · {counts.total}{' '}
        {pluralize({ count: counts.total, singular: 'indicateur', plural: 'indicateurs' })}
      </h2>
      <div className="grid gap-3 md:grid-cols-[2fr_1fr_1fr]">
        <ConfianceRepartition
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
        {ALERTES_INDICATEUR.map((alerte) => (
          <AlerteToggle
            key={alerte}
            alerte={alerte}
            count={counts.alertes[alerte]}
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
      {hasSituationFilter(filters) ? (
        <ActiveFilters
          filters={filters}
          onRemoveConfiance={(confiance) =>
            onFiltersChange(toggleConfiance({ filters, confiance }))
          }
          onRemoveAlerte={(alerte) => onFiltersChange(toggleAlerte({ filters, alerte }))}
          onClear={() => onFiltersChange(NO_FILTER)}
        />
      ) : null}
    </section>
  )
}
