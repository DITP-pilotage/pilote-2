import { individuPublicIdSchema } from '@pilote/kpilote-shared/individu'
import { referentielPublicIdSchema } from '@pilote/kpilote-shared/referentiel'
import { collectionPublicIdSchema } from '@pilote/kpilote-shared/publicIds'
import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute, Link, redirect, useNavigate } from '@tanstack/react-router'
import { Suspense, startTransition, useEffect } from 'react'
import { z } from 'zod'

import { analyticsEvents } from '@pilote/kpilote-shared/analytics/events'

import { analytics } from '@/analytics/tracker'
import { RouteError } from '@/components/RouteError'
import { RouteLoading } from '@/components/RouteLoading'
import { SectionCommentaire } from '@/components/commentaires/SectionCommentaire'
import { CollectionCommentaireConfigProvider } from '@/components/collections/CollectionCommentaireConfigProvider'
import { CollectionGouvernanceTab } from '@/components/collections/CollectionGouvernanceTab'
import { CollectionTauxProgression } from '@/components/collections/CollectionTauxProgression'
import { FieldIndividuSelect } from '@/components/indicateurs/FieldIndividuSelect'
import { IndicateurCard } from '@/components/indicateurs/IndicateurCard'
import { BackLink } from '@pilote/kpilote-ui/BackLink'
import { CardGrid } from '@pilote/kpilote-ui/CardGrid'
import { EmptyState } from '@pilote/kpilote-ui/EmptyState'
import { Page } from '@pilote/kpilote-ui/Page'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@pilote/kpilote-ui/Tabs'
import { Text } from '@pilote/kpilote-ui/Typography'
import { ensureIndividuReferentielPair } from '@/lib/individus/pair'
import { useRecordVisit } from '@/lib/recentlyVisited'
import { indicateursQueryOptions, loadIndicateurs } from '@/queries/indicateurs'
import {
  loadCollection,
  collectionQueryOptions,
  collectionTauxProgressionQueryOptions,
} from '@/queries/collections'
import {
  allReferentielsQueryOptions,
  loadAllReferentielIds,
  useIndividuHierarchy,
} from '@/queries/referentiels'

const paramsSchema = z.object({
  id: collectionPublicIdSchema,
})

const searchSchema = z.object({
  individu: individuPublicIdSchema.optional(),
  referentiel: referentielPublicIdSchema.optional(),
  // Sélection du tableau de bord, rendue par le lien de retour.
  selectedIndividus: z.string().optional(),
  onglet: z.enum(['resultats', 'gouvernance', 'confiance', 'commentaires']).default('resultats'),
})

export const Route = createFileRoute('/_authenticated/collections/$id')({
  staticData: {
    title: 'Collection',
    documentTitle: ({ collection }: { collection: Awaited<ReturnType<typeof loadCollection>> }) =>
      collection.nom,
  },
  params: {
    parse: (raw) => paramsSchema.parse(raw),
    stringify: ({ id }) => ({ id }),
  },
  validateSearch: searchSchema,
  loaderDeps: ({ search }) => ({ individu: search.individu, referentiel: search.referentiel }),
  loader: async ({ context, params, deps, location }) => {
    const { queryClient } = context
    const collection = await loadCollection({ queryClient, collectionId: params.id })
    const indicateurIds = collection.indicateurs.map((lien) => lien.id)
    if (indicateurIds.length > 0) {
      await loadIndicateurs({ queryClient, query: { ids: indicateurIds } })
    }

    const referentielIds = await loadAllReferentielIds({ queryClient })
    await ensureIndividuReferentielPair({
      queryClient,
      referentielIds,
      deps,
      onMismatch: ({ individu, referentiel }) => {
        throw redirect({
          to: '/collections/$id',
          params,
          // On préserve le reste du search (onglet…) : seul le couple
          // individu/referentiel est corrigé. Sinon un lien profond vers un
          // onglet (ex. depuis la palette ⌘K) le perdrait au redirect.
          search: { ...location.search, individu, referentiel },
          replace: true,
        })
      },
    })

    if (deps.individu) {
      await queryClient.prefetchQuery(
        collectionTauxProgressionQueryOptions({ collectionId: params.id, individu: deps.individu }),
      )
    }

    return { collection }
  },
  pendingComponent: () => <RouteLoading message="Chargement de la collection…" />,
  errorComponent: RouteError,
  component: CollectionDetailComponent,
})

function CollectionDetailComponent() {
  const { id } = Route.useParams()
  const search = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })
  const { data: collection } = useSuspenseQuery(collectionQueryOptions(id))
  useRecordVisit({ type: 'collection', id: collection.id, label: collection.nom })
  const indicateurIds = collection.indicateurs.map((lien) => lien.id)
  const { data: indicateurs } = useSuspenseQuery(indicateursQueryOptions({ ids: indicateurIds }))
  const { data: referentiels } = useSuspenseQuery(allReferentielsQueryOptions)
  const referentielIds = referentiels.map((r) => r.id)
  const { groups } = useIndividuHierarchy(referentielIds)

  // Re-tri selon l'ordre de la collection : la query indicateurs ne garantit pas
  // l'ordre du filtre `ids`.
  const indicateurById = new Map(indicateurs.items.map((i) => [i.id, i]))
  const orderedIndicateurs = indicateurIds
    .map((indicateurId) => indicateurById.get(indicateurId))
    .filter((i): i is NonNullable<typeof i> => i !== undefined)

  // Emis aussi a l'arrivee sur la page, pas seulement au changement d'onglet :
  // un lien profond ou l'onglet par defaut sont des consultations.
  useEffect(() => {
    if (search.onglet === 'gouvernance') {
      analytics.trackEvent(analyticsEvents.collection.gouvernanceView({ entity_id: id }))
      return
    }
    if (search.onglet === 'resultats') {
      analytics.trackEvent(
        analyticsEvents.collection.resultatsView({
          entity_id: id,
          indicateurs_count: orderedIndicateurs.length,
        }),
      )
      return
    }
    analytics.trackEvent(
      analyticsEvents.commentaire.sectionView({
        entity_type: 'collection',
        section: search.onglet,
      }),
    )
  }, [id, search.onglet, orderedIndicateurs.length])

  const back = (
    <BackLink asChild>
      <Link to="/collections" search={{ selectedIndividus: search.selectedIndividus }}>
        Tableau de bord
      </Link>
    </BackLink>
  )

  const cardContext =
    search.individu && search.referentiel
      ? { individu: search.individu, referentiel: search.referentiel }
      : undefined

  return (
    <Page title={collection.nom} description={collection.description ?? undefined} back={back}>
      <Tabs
        value={search.onglet}
        onValueChange={(onglet) => {
          analytics.trackEvent(analyticsEvents.collection.onglet({ entity_id: id, onglet }))
          void navigate({
            search: (prev) => ({ ...prev, onglet: onglet as typeof search.onglet }),
          })
        }}
      >
        <TabsList>
          <TabsTrigger value="resultats">Résultats</TabsTrigger>
          <TabsTrigger value="gouvernance">Gouvernance</TabsTrigger>
          <TabsTrigger value="confiance">Niveaux de confiance</TabsTrigger>
          <TabsTrigger value="commentaires">Commentaires</TabsTrigger>
        </TabsList>

        {/* TabsContent n'a plus de cadre ni de padding : l'espace sous les onglets se pose ici. */}
        <TabsContent value="resultats" className="pt-7">
          <div className="flex flex-col gap-6">
            {search.individu && (
              <>
                {/* Sélecteur d'individu propre à l'onglet Résultats : positionné sous
                    la navigation primaire et masqué sur les autres onglets. */}
                <div className="max-w-md">
                  <FieldIndividuSelect
                    referentielIds={referentielIds}
                    value={search.individu}
                    onChange={({ individu, referentiel }) => {
                      analytics.trackEvent(
                        analyticsEvents.collection.individuChange({ referentiel_id: referentiel }),
                      )
                      startTransition(() => {
                        void navigate({
                          search: (prev) => ({ ...prev, individu, referentiel }),
                        })
                      })
                    }}
                  />
                </div>
                <div className="max-w-xs">
                  <CollectionTauxProgression collectionId={id} individu={search.individu} />
                </div>
              </>
            )}

            <Text as="span" variant="kicker" tone="muted">
              {orderedIndicateurs.length} indicateur{orderedIndicateurs.length > 1 ? 's' : ''}
            </Text>
            {orderedIndicateurs.length === 0 ? (
              <EmptyState title="Cette collection ne contient aucun indicateur." />
            ) : (
              <CardGrid>
                {orderedIndicateurs.map((indicateur) => (
                  <IndicateurCard
                    key={indicateur.id}
                    indicateur={indicateur}
                    groups={groups}
                    source="collection"
                    collectionId={id}
                    {...(cardContext
                      ? {
                          reading: {
                            individus: [cardContext.individu],
                            link: {
                              ...cardContext,
                              ...(search.selectedIndividus
                                ? { selectedIndividus: search.selectedIndividus }
                                : {}),
                            },
                            isUnavailable: false,
                          },
                        }
                      : {})}
                  />
                ))}
              </CardGrid>
            )}
          </div>
        </TabsContent>

        <TabsContent value="gouvernance" className="pt-7">
          <CollectionGouvernanceTab
            responsables={collection.responsables}
            contactsUtiles={collection.contactsUtiles}
          />
        </TabsContent>

        <TabsContent value="confiance" className="pt-7">
          <CollectionCommentaireConfigProvider collectionId={id}>
            <Suspense fallback={<RouteLoading message="Chargement des commentaires…" />}>
              <SectionCommentaire type="CONFIANCE" />
            </Suspense>
          </CollectionCommentaireConfigProvider>
        </TabsContent>

        <TabsContent value="commentaires" className="pt-7">
          <CollectionCommentaireConfigProvider collectionId={id}>
            <Suspense fallback={<RouteLoading message="Chargement des commentaires…" />}>
              <SectionCommentaire type="DEFAUT" />
            </Suspense>
          </CollectionCommentaireConfigProvider>
        </TabsContent>
      </Tabs>
    </Page>
  )
}
