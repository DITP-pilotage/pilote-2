import {
  type CountIndicateurSituationsQuery,
  type IndicateurApiModel,
  type ListIndicateursQuery,
} from '@pilote/kpilote-shared/indicateur'
import { hasSituationFilter, type SituationFilters } from '@pilote/kpilote-shared/situation'
import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute, redirect, useNavigate } from '@tanstack/react-router'
import { startTransition, Suspense } from 'react'
import { z } from 'zod'
import { joinCsv, splitCsv } from '@pilote/kpilote-shared/texte'

import { analyticsEvents } from '@pilote/kpilote-shared/analytics/events'
import { DashboardStickybar } from '@/components/DashboardStickybar'
import { DashboardSwitch } from '@/components/DashboardSwitch'
import { analytics } from '@/analytics/tracker'
import { SituationOverview } from '@/components/situation-overview/SituationOverview'
import { SituationOverviewUnavailable } from '@/components/situation-overview/SituationOverviewUnavailable'
import { FilteredIndicateursDescription } from '@/components/situation-overview/FilteredIndicateursDescription'
import { FilteredIndicateursEmptyState } from '@/components/situation-overview/FilteredIndicateursEmptyState'
import { NoIndicateurEmptyState } from '@/components/situation-overview/NoIndicateurEmptyState'
import { RouteError } from '@/components/RouteError'
import { RouteLoading } from '@/components/RouteLoading'
import { IndicateurCard } from '@/components/indicateurs/IndicateurCard'
import { IndicateurPinButton } from '@/components/indicateurs/IndicateurPinButton'
import { CardGrid } from '@pilote/kpilote-ui/CardGrid'
import { ErrorBoundary } from '@pilote/kpilote-ui/ErrorBoundary'
import { Page } from '@pilote/kpilote-ui/Page'
import { Section } from '@pilote/kpilote-ui/Section'
import { ensureSelectionIndividus } from '@/lib/individus/ensureSelection'
import { resolveIndicateurReading } from '@/lib/individus/selection'
import {
  NO_SITUATION_FILTER,
  readSituationFilters,
  writeSituationFilters,
} from '@/lib/situationFilters'
import { DEFAULT_PAGE_SIZE, Pagination } from '@pilote/kpilote-ui/Pagination'
import {
  indicateursEpinglesQueryOptions,
  indicateursQueryOptions,
  loadIndicateurs,
  loadIndicateursEpingles,
  prefetchIndicateurSituationCounts,
} from '@/queries/indicateurs'
import {
  allReferentielsQueryOptions,
  loadAllReferentielIds,
  useIndividuHierarchy,
} from '@/queries/referentiels'

const indicateursSearchSchema = z.object({
  cursor: z.string().optional(),
  pageSize: z.coerce.number().int().min(1).max(100).optional(),
  // Sélection d'individus, un par stack de référentiels (`DEPT-84,BV-05`).
  selectedIndividus: z.string().optional(),
  // Filtres du bloc « En un coup d'œil » (`OBJECTIF_COMPROMIS,NON_RENSEIGNE`).
  confiances: z.string().optional(),
  alertes: z.string().optional(),
})

type IndicateursSearch = z.infer<typeof indicateursSearchSchema>

// Le tableau de bord n'affiche que les indicateurs attribués à l'utilisateur : les
// indicateurs visibles seulement parce qu'ils sont publics n'y figurent pas (PIL-1976).
// La sélection ordonne la liste : les indicateurs qu'elle concerne passent en tête.
// Les compteurs portent sur le même périmètre que la liste, sans pagination.
const toSituationCountsQuery = ({
  selectedIndividus,
  confiances,
  alertes,
}: IndicateursSearch): CountIndicateurSituationsQuery => {
  const selection = splitCsv(selectedIndividus)
  const filters = readSituationFilters({ confiances, alertes })
  return {
    acces: 'attribue',
    ...(selection.length > 0 ? { individus: selection } : {}),
    ...(filters.confiances.length > 0 ? { confiances: [...filters.confiances] } : {}),
    ...(filters.alertes.length > 0 ? { alertes: [...filters.alertes] } : {}),
  }
}

const toIndicateursQuery = ({
  cursor,
  pageSize,
  ...search
}: IndicateursSearch): ListIndicateursQuery => ({
  ...toSituationCountsQuery(search),
  ...(cursor ? { cursor } : {}),
  pageSize: pageSize ?? DEFAULT_PAGE_SIZE,
})

export const Route = createFileRoute('/_authenticated/indicateurs/')({
  staticData: { title: 'Indicateurs' },
  validateSearch: indicateursSearchSchema,
  loaderDeps: ({ search }) => search,
  loader: async ({ context, deps }) => {
    const { queryClient } = context
    const referentielIds = await loadAllReferentielIds({ queryClient })
    await ensureSelectionIndividus({
      queryClient,
      referentielIds,
      selectedIndividus: deps.selectedIndividus,
      onChange: (selectedIndividus) => {
        throw redirect({
          to: '/indicateurs',
          search: { ...deps, selectedIndividus },
          replace: true,
        })
      },
    })

    const [indicateurs] = await Promise.all([
      loadIndicateurs({ queryClient, query: toIndicateursQuery(deps) }),
      loadIndicateursEpingles({ queryClient, individus: splitCsv(deps.selectedIndividus) }),
      prefetchIndicateurSituationCounts({ queryClient, query: toSituationCountsQuery(deps) }),
    ])
    return indicateurs
  },
  pendingComponent: () => <RouteLoading message="Chargement des indicateurs…" />,
  errorComponent: RouteError,
  component: IndicateursListComponent,
})

function IndicateursListComponent() {
  const search = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const { data } = useSuspenseQuery(indicateursQueryOptions(toIndicateursQuery(search)))
  const { data: referentiels } = useSuspenseQuery(allReferentielsQueryOptions)
  const referentielIds = referentiels.map((r) => r.id)
  const { nodes, groups } = useIndividuHierarchy(referentielIds)
  const selection = splitCsv(search.selectedIndividus)
  const { data: epingles } = useSuspenseQuery(
    indicateursEpinglesQueryOptions({ individus: selection }),
  )
  const situationFilters = readSituationFilters(search)
  const changeSituationFilters = (next: SituationFilters) => {
    // Le curseur ne vaut que pour les filtres qui l'ont produit.
    startTransition(() => {
      void navigate({
        search: (prev) => ({ ...prev, ...writeSituationFilters(next), cursor: undefined }),
      })
    })
  }
  // La liste filtrée et la liste complète diffèrent par leur titre et leur état vide :
  // la page choisit sa variante une fois.
  const listVariant = hasSituationFilter(situationFilters)
    ? {
        count: undefined,
        description: (
          <FilteredIndicateursDescription
            count={data.total}
            query={toSituationCountsQuery(search)}
          />
        ),
        emptyState: (
          <FilteredIndicateursEmptyState
            onClear={() => changeSituationFilters(NO_SITUATION_FILTER)}
          />
        ),
      }
    : { count: data.total, description: undefined, emptyState: <NoIndicateurEmptyState /> }
  const pinnedIds = new Set(epingles.items.map((indicateur) => indicateur.id))
  const readingOf = (indicateur: IndicateurApiModel) =>
    resolveIndicateurReading({
      selection,
      nodes,
      referentielIds: indicateur.referentiels.map((ref) => ref.id),
    })

  return (
    <Page
      title="Tableau de bord"
      description="Consultez et gérez vos indicateurs par valeur ou par collection."
      stickybar={
        <DashboardStickybar
          groups={groups}
          selection={selection}
          onSelectionChange={(next) => {
            // Le curseur ne vaut que pour la sélection qui l'a produit.
            const selectedIndividus = joinCsv(next)
            startTransition(() => {
              void navigate({
                search: (prev) => ({ ...prev, selectedIndividus, cursor: undefined }),
              })
            })
          }}
        />
      }
    >
      <div className="mb-7">
        <ErrorBoundary
          fallback={<SituationOverviewUnavailable />}
          resetKey={JSON.stringify(toSituationCountsQuery(search))}
        >
          <Suspense fallback={null}>
            <SituationOverview
              query={toSituationCountsQuery(search)}
              filters={situationFilters}
              onFiltersChange={changeSituationFilters}
            />
          </Suspense>
        </ErrorBoundary>
      </div>

      {/* Sélecteur de vue discret, rapproché de la première section : sa marge remplace
          l'espace que Page pose entre deux sections. */}
      <div className="mb-7">
        <DashboardSwitch />
      </div>

      {/* Le nombre d'indicateurs s'écrit à côté du titre de section, pas sur sa propre ligne. */}
      {epingles.items.length > 0 ? (
        <Section tone="plain" title="Indicateurs épinglés" count={epingles.items.length}>
          <CardGrid>
            {epingles.items.map((indicateur) => (
              <IndicateurCard
                key={indicateur.id}
                indicateur={indicateur}
                groups={groups}
                source="dashboard"
                reading={readingOf(indicateur)}
                actions={
                  <IndicateurPinButton indicateur={indicateur} isPinned source="dashboard" />
                }
              />
            ))}
          </CardGrid>
        </Section>
      ) : null}

      <Section
        tone="plain"
        title="Mes indicateurs"
        count={listVariant.count}
        description={listVariant.description}
      >
        <div className="flex flex-col gap-3.5">
          {data.items.length === 0 ? (
            listVariant.emptyState
          ) : (
            <CardGrid>
              {data.items.map((indicateur) => (
                <IndicateurCard
                  key={indicateur.id}
                  indicateur={indicateur}
                  groups={groups}
                  source="dashboard"
                  reading={readingOf(indicateur)}
                  actions={
                    <IndicateurPinButton
                      indicateur={indicateur}
                      isPinned={pinnedIds.has(indicateur.id)}
                      source="dashboard"
                    />
                  }
                />
              ))}
            </CardGrid>
          )}

          <Pagination
            hasNext={data.pagination.hasMore}
            onNext={() => {
              const next = data.pagination.cursor
              if (!next) return
              analytics.trackEvent(
                analyticsEvents.dashboard.paginationNext({
                  entity_type: 'indicateur',
                  page_size: search.pageSize ?? DEFAULT_PAGE_SIZE,
                }),
              )
              void navigate({ search: (prev) => ({ ...prev, cursor: next }) })
            }}
            pageSize={search.pageSize ?? DEFAULT_PAGE_SIZE}
            onPageSizeChange={(pageSize) => {
              analytics.trackEvent(
                analyticsEvents.dashboard.paginationSize({
                  entity_type: 'indicateur',
                  page_size: pageSize,
                }),
              )
              void navigate({ search: (prev) => ({ ...prev, pageSize, cursor: undefined }) })
            }}
          />
        </div>
      </Section>
    </Page>
  )
}
