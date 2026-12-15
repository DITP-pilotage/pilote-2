import { FEATURE_TABLEAU_VALEURS } from '@pilote/kpilote-shared/feature'
import { indicateurPublicIdSchema } from '@pilote/kpilote-shared/publicIds'
import { individuPublicIdSchema } from '@pilote/kpilote-shared/individu'
import { referentielPublicIdSchema } from '@pilote/kpilote-shared/referentiel'
import { useSuspenseQuery } from '@tanstack/react-query'
import { createFileRoute, Link, redirect, useNavigate } from '@tanstack/react-router'
import { Upload } from 'lucide-react'
import { startTransition, useCallback, useEffect } from 'react'
import { z } from 'zod'

import { analyticsEvents } from '@pilote/kpilote-shared/analytics/events'

import { analytics } from '@/analytics/tracker'
import { RouteError } from '@/components/RouteError'
import { RouteLoading } from '@/components/RouteLoading'
import { IndicateurMetadonnees } from '@/components/indicateurs/IndicateurMetadonnees'
import { IndicateurResultatsTab } from '@/components/indicateurs/IndicateurResultatsTab'
import { FieldIndividuSelect } from '@/components/indicateurs/FieldIndividuSelect'
import { TableauValeursTab } from '@/components/indicateurs/tableau-valeurs/TableauValeursTab'
import { useImportModal } from '@/components/import-valeurs/useImportModal'
import { usePageFileDrop } from '@/lib/usePageFileDrop'
import { BackLink } from '@pilote/kpilote-ui/BackLink'
import { Button } from '@pilote/kpilote-ui/Button'
import { EmptyState } from '@pilote/kpilote-ui/EmptyState'
import { Page, PageStickybar } from '@pilote/kpilote-ui/Page'
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@pilote/kpilote-ui/Tabs'
import { ModaliteSelect } from '@/components/indicateurs/ModaliteSelect'
import {
  parseModalitesParam,
  readSelection,
  selectedModalites,
  selectionLabel,
  setModalite,
  writeSelection,
} from '@/lib/axes/selection'
import { ensureIndividuReferentielPair } from '@/lib/individus/pair'
import { useRecordVisit } from '@/lib/recentlyVisited'
import { loadAxesWithModalites, useAxesWithModalites } from '@/queries/axes'
import { loadIndicateurCommentaires } from '@/queries/commentaires'
import {
  indicateurQueryOptions,
  loadIndicateur,
  prefetchIndicateurValeursForIndividu,
} from '@/queries/indicateurs'
import { useCanWriteDataIndicateur } from '@/queries/mePermissions'
import { useFeature } from '@/queries/meFeature'

const paramsSchema = z.object({
  id: indicateurPublicIdSchema,
})

const VIEW_EVENT_BY_ONGLET = {
  resultats: analyticsEvents.indicateur.resultatsView,
  valeurs: analyticsEvents.indicateur.valeursView,
  metadonnees: analyticsEvents.indicateur.metadonneesView,
} as const

const searchSchema = z.object({
  individu: individuPublicIdSchema.optional(),
  referentiel: referentielPublicIdSchema.optional(),
  // Sélection du tableau de bord, rendue par le lien de retour.
  selectedIndividus: z.string().optional(),
  // Modalités séparées par une virgule, au plus une par axe ; un axe absent vaut « Tous ».
  modalites: z.string().optional(),
  // Axe du graphique « Décomposer par » ; un axe non déclaré est ignoré.
  decomposer: z.string().optional(),
  onglet: z.enum(['resultats', 'valeurs', 'metadonnees']).default('resultats'),
})

export const Route = createFileRoute('/_authenticated/indicateurs/$id')({
  staticData: {
    title: 'Indicateur',
    documentTitle: ({ indicateur }: { indicateur: Awaited<ReturnType<typeof loadIndicateur>> }) =>
      indicateur.nom,
  },
  params: {
    parse: (raw) => paramsSchema.parse(raw),
    stringify: ({ id }) => ({ id }),
  },
  validateSearch: searchSchema,
  loaderDeps: ({ search }) => ({
    individu: search.individu,
    referentiel: search.referentiel,
    modalites: search.modalites,
    isTableauValeurs: search.onglet === 'valeurs',
  }),
  loader: async ({ context, params, deps, location }) => {
    const { queryClient } = context
    const indicateur = await loadIndicateur({ queryClient, indicateurId: params.id })

    // Une modalité inconnue ou en double sur un axe ferait échouer les lectures (400) :
    // on la retire de l'URL plutôt que d'afficher une erreur.
    const axes = await loadAxesWithModalites({ queryClient, axes: indicateur.axes })
    const selection = readSelection({ axes, modalites: parseModalitesParam(deps.modalites) })
    const modalites = writeSelection({ axes, selection })
    if (modalites !== deps.modalites) {
      throw redirect({
        to: '/indicateurs/$id',
        params,
        search: { ...location.search, modalites },
        hash: location.hash,
        replace: true,
      })
    }

    const referentielIds = indicateur.referentiels.map((configuration) => configuration.id)
    const pair = await ensureIndividuReferentielPair({
      queryClient,
      referentielIds,
      deps,
      onMismatch: ({ individu, referentiel }) => {
        throw redirect({
          to: '/indicateurs/$id',
          params,
          // On préserve le reste du search (onglet…) et l'ancre : seul le
          // couple individu/referentiel est corrigé. Sinon un lien profond vers
          // une section (ex. depuis la palette ⌘K) la perdrait au redirect.
          search: { ...location.search, individu, referentiel },
          hash: location.hash,
          replace: true,
        })
      },
    })

    if (pair) {
      const resultats = Promise.all([
        prefetchIndicateurValeursForIndividu({
          queryClient,
          indicateurId: params.id,
          individuId: pair.individu,
          referentielId: pair.referentiel,
          modalites: selectedModalites({ axes, selection }),
        }),
        loadIndicateurCommentaires({
          queryClient,
          indicateurId: params.id,
          individuId: pair.individu,
        }),
      ])
      // Le tableau des valeurs ne lit rien de l'onglet Résultats : changer d'individu depuis
      // sa barre n'attend pas ces lectures, qui partent quand même pour que Résultats soit prêt.
      // Leur échec se dira dans l'onglet Résultats, pas à la place du tableau.
      if (deps.isTableauValeurs) void resultats.catch(() => undefined)
      else await resultats
    }

    return { indicateur }
  },
  pendingComponent: () => <RouteLoading message="Chargement de l'indicateur…" />,
  errorComponent: RouteError,
  component: IndicateurDetailComponent,
})

function IndicateurDetailComponent() {
  const { id } = Route.useParams()
  const search = Route.useSearch()
  const navigate = useNavigate({ from: Route.fullPath })

  const { data: indicateur } = useSuspenseQuery(indicateurQueryOptions(id))
  useRecordVisit({ type: 'indicateur', id: indicateur.id, label: indicateur.nom })

  const axes = useAxesWithModalites(indicateur.axes)
  const selection = readSelection({ axes, modalites: parseModalitesParam(search.modalites) })
  const modalites = selectedModalites({ axes, selection })

  // Les événements de consultation partent aussi à l'arrivée sur la page, pas
  // seulement au changement d'onglet : un lien profond ou l'onglet par défaut
  // sont des consultations que le seul `switch` manquerait.
  const hasTableauValeurs = useFeature(FEATURE_TABLEAU_VALEURS)
  // Un lien vers l'onglet Tableau des valeurs, sans la feature, retombe sur Résultats.
  const onglet = search.onglet === 'valeurs' && !hasTableauValeurs ? 'resultats' : search.onglet
  useEffect(() => {
    analytics.trackEvent(VIEW_EVENT_BY_ONGLET[onglet]({ entity_id: id }))
  }, [id, onglet])

  const canWrite = useCanWriteDataIndicateur(id)
  const { open, target } = useImportModal()

  const onFile = useCallback(
    (file: File) =>
      open({ indicateur: { id: indicateur.id, nom: indicateur.nom }, initialFile: file }),
    [open, indicateur.id, indicateur.nom],
  )
  // Désactive le drop de page quand la modale d'import est ouverte : le drop doit
  // viser la dropzone de la modale, pas déclencher un second overlay par-dessus.
  const { isDragging } = usePageFileDrop({ enabled: canWrite && target === null, onFile })

  const actionsFiche = canWrite ? (
    <Button
      variant="secondary"
      onClick={() => open({ indicateur: { id: indicateur.id, nom: indicateur.nom } })}
    >
      <Upload />
      Importer des valeurs
    </Button>
  ) : null

  const back = (
    <BackLink asChild>
      <Link to="/indicateurs" search={{ selectedIndividus: search.selectedIndividus }}>
        Tableau de bord
      </Link>
    </BackLink>
  )

  if (indicateur.referentiels.length === 0) {
    return (
      <Page
        title={indicateur.nom}
        titleHint={indicateur.id}
        titleTone="primary"
        titleSize="title-lg"
        back={back}
      >
        <EmptyState title="Aucun référentiel associé à cet indicateur." />
      </Page>
    )
  }

  if (!search.individu || !search.referentiel) {
    return (
      <Page
        title={indicateur.nom}
        titleHint={indicateur.id}
        titleTone="primary"
        titleSize="title-lg"
        back={back}
      >
        <EmptyState title="Aucun individu disponible dans les référentiels liés." />
      </Page>
    )
  }

  const individuId = search.individu
  const referentielId = search.referentiel
  const referentielIds = indicateur.referentiels.map((c) => c.id)
  const referentielNom = indicateur.referentiels.find((c) => c.id === referentielId)?.nom ?? null
  // L'individu se choisit dans la barre de l'onglet Résultats et dans celle du tableau des
  // valeurs.
  const changeIndividu = ({ individu, referentiel }: { individu: string; referentiel: string }) => {
    analytics.trackEvent(analyticsEvents.indicateur.individuChange({ referentiel_id: referentiel }))
    startTransition(() => {
      void navigate({
        search: (prev) => ({ ...prev, individu, referentiel }),
        // Le sélecteur peut être utilisé depuis la barre collante, en
        // bas de page : on garde la position de lecture.
        resetScroll: false,
      })
    })
  }

  return (
    <Page
      title={indicateur.nom}
      titleHint={indicateur.id}
      titleTone="primary"
      titleSize="title-lg"
      back={back}
      actions={actionsFiche}
    >
      <Tabs
        value={onglet}
        onValueChange={(next) => {
          analytics.trackEvent(analyticsEvents.indicateur.onglet({ entity_id: id, onglet: next }))
          void navigate({
            search: (prev) => ({ ...prev, onglet: next as typeof search.onglet }),
          })
        }}
      >
        {/* Le filet des onglets court d'un bord à l'autre de la page, comme celui de la
            barre de contexte qui le suit. */}
        <TabsList className="-mx-6 px-6 sm:-mx-8 sm:px-8">
          <TabsTrigger value="resultats">Résultats</TabsTrigger>
          <TabsTrigger value="metadonnees">Informations sur l'indicateur</TabsTrigger>
          {hasTableauValeurs ? (
            <TabsTrigger value="valeurs">Tableau des valeurs</TabsTrigger>
          ) : null}
        </TabsList>

        <TabsContent value="resultats">
          {/* Sélecteurs propres à l'onglet Résultats : sous la navigation primaire,
              masqués sur l'onglet Informations. La barre est celle de Page : collante
              sous l'en-tête de l'application, pour changer de périmètre sans remonter.
              Sur une ligne pour qu'elle reste basse : les sélecteurs se partagent la
              largeur plutôt que de passer à la ligne. */}
          <PageStickybar className="md:flex-nowrap">
            <div className="w-full md:w-auto md:min-w-0 md:max-w-md md:flex-2">
              <FieldIndividuSelect
                inline
                referentielIds={referentielIds}
                value={individuId}
                onChange={changeIndividu}
              />
            </div>
            {axes.map((axe) => (
              <div key={axe.id} className="w-full md:w-auto md:min-w-0 md:max-w-xs md:flex-1">
                <ModaliteSelect
                  axe={axe}
                  value={selection.get(axe.id) ?? null}
                  onChange={(modalite) => {
                    const next = setModalite({ selection, axeId: axe.id, modalite })
                    startTransition(() => {
                      void navigate({
                        search: (prev) => ({
                          ...prev,
                          modalites: writeSelection({ axes, selection: next }),
                        }),
                        resetScroll: false,
                      })
                    })
                  }}
                />
              </div>
            ))}
          </PageStickybar>
          <div className="pt-7">
            <IndicateurResultatsTab
              indicateurId={id}
              individuId={individuId}
              referentielId={referentielId}
              unite={indicateur.unite}
              sensSouhaite={indicateur.sensSouhaite}
              cibleAttendue={indicateur.cibleAttendue}
              referentielNom={referentielNom}
              modalites={modalites}
              legend={selectionLabel({ axes, selection })}
              axes={axes}
              selection={selection}
              decomposer={search.decomposer}
              onDecomposerChange={(decomposer) => {
                startTransition(() => {
                  void navigate({ search: (prev) => ({ ...prev, decomposer }), resetScroll: false })
                })
              }}
            />
          </div>
        </TabsContent>

        {/* Pas de barre de sélecteurs ici : le tableau porte son sélecteur d'individu et montre
            toutes les modalités. */}
        {hasTableauValeurs ? (
          <TabsContent value="valeurs" className="pt-7">
            <TableauValeursTab
              // Un autre indicateur a d'autres axes : le tableau repart de zéro.
              key={id}
              indicateurId={id}
              individuId={individuId}
              referentielIds={referentielIds}
              declarations={indicateur.axes}
              onIndividuChange={changeIndividu}
            />
          </TabsContent>
        ) : null}

        <TabsContent value="metadonnees" className="pt-7">
          <IndicateurMetadonnees indicateur={indicateur} />
        </TabsContent>
      </Tabs>

      {isDragging ? (
        <div className="pointer-events-none fixed inset-0 z-40 flex items-center justify-center bg-primary/10 p-8 backdrop-blur-sm">
          <div className="flex h-full w-full flex-col items-center justify-center rounded-lg border-2 border-dashed border-primary/40 bg-surface/70">
            <p className="text-lg font-bold text-primary">Déposez votre fichier CSV ou Excel</p>
            <p className="text-sm text-primary/70">Il sera chargé dans la fenêtre d'import</p>
          </div>
        </div>
      ) : null}
    </Page>
  )
}
