import { analyticsEvents } from '@pilote/kpilote-shared/analytics/events'
import { type CountIndicateurSituationsQuery } from '@pilote/kpilote-shared/indicateur'
import {
  ALERTES_INDICATEUR,
  hasSituationFilter,
  type SituationFilters,
} from '@pilote/kpilote-shared/situation'
import { NumberSkeleton } from '@pilote/kpilote-ui/NumberSkeleton'
import { Heading } from '@pilote/kpilote-ui/Typography'
import { keepPreviousData, useQuery } from '@tanstack/react-query'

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
  // Le bloc s'affiche tout de suite, un squelette à la place de chaque nombre jusqu'à
  // l'arrivée des compteurs. À un changement de filtre ou de sélection, il garde les précédents
  // pendant le calcul. Les filtres, eux, suivent tout de suite.
  const { data, isPlaceholderData } = useQuery({
    ...indicateurSituationCountsQueryOptions(query),
    placeholderData: keepPreviousData,
    throwOnError: true,
  })
  const titleId = 'situation-overview-title'
  // `undefined` tant que les compteurs n'ont pas répondu (la phrase est en squelette),
  // `null` quand le périmètre n'a aucun indicateur (pas de phrase).
  const summary = data
    ? situationSummary({
        total: data.total,
        scopeTotal: data.scopeTotal,
        hasSelection: (query.individus?.length ?? 0) > 0,
      })
    : undefined
  return (
    <section
      aria-labelledby={titleId}
      aria-busy={data === undefined || isPlaceholderData}
      className="flex flex-col gap-3 rounded-lg bg-surface-tinted px-5 pt-3.5 pb-5"
    >
      <div className="flex items-baseline justify-between gap-4">
        <Heading as="h2" size="eyebrow" tone="primary" id={titleId}>
          En un coup d’œil
        </Heading>
        {/* Toujours affiché, désactivé sans filtre : le bloc ne bouge pas au premier clic. */}
        <button
          type="button"
          disabled={!hasSituationFilter(filters)}
          onClick={() => onFiltersChange(NO_SITUATION_FILTER)}
          className="cursor-pointer text-sm text-primary underline disabled:cursor-default disabled:text-disabled-foreground disabled:no-underline"
        >
          Tout effacer
        </button>
      </div>
      {/* Comme la maquette : la confiance, puis une carte par alerte, sur une ligne. */}
      <div className="grid gap-3 md:grid-cols-[minmax(0,5fr)_minmax(0,2fr)_minmax(0,2fr)]">
        <ConfianceDistribution
          counts={data}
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
            count={data?.alertes[alerte]}
            indicateurs={data?.alerteIndicateurs[alerte] ?? []}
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
      {summary === null ? null : (
        <p className="text-xs text-text-muted">
          {summary ?? <NumberSkeleton className="w-[60ch]" />}
        </p>
      )}
    </section>
  )
}
