import {
  type CountIndicateurSituationsQuery,
  type ListIndicateursQuery,
} from '@pilote/kpilote-shared/indicateur'
import { MAX_PAGE_SIZE } from '@pilote/kpilote-shared/pagination'
import { type QueryClient, queryOptions } from '@tanstack/react-query'
import { Semaphore } from 'es-toolkit'

import {
  fetchIndicateurById,
  fetchIndicateurs,
  fetchIndicateurSituationCounts,
  fetchIndividusForIndicateur,
  fetchSyntheseIndividus,
  fetchTauxProgressionForIndicateur,
  fetchValeursByCombinaison,
  fetchValeursByIndividu,
  fetchValeursForIndicateur,
  fetchValeursRemarquablesForIndicateur,
} from '@/api/indicateurs'
import { retryUnlessRefused } from '@/lib/apiError'

import { latestTauxProgressionQueryOptions } from './tauxProgression'
import { DEFAULT_STALE_TIME, fetchAllPaginatedItems } from './utils'

// Segments de clé : la liste complète (palette ⌘K), distincte des listes paginées, et
// les compteurs du bloc de situation.
const ALL_INDICATEURS_KEY = 'all'
const SITUATION_COUNTS_KEY = 'compteurs'

export const indicateursQueryOptions = (params: ListIndicateursQuery) =>
  queryOptions({
    queryKey: ['indicateurs', params],
    queryFn: () => fetchIndicateurs(params),
    staleTime: DEFAULT_STALE_TIME,
  })

export const indicateurSituationCountsQueryOptions = (params: CountIndicateurSituationsQuery) =>
  queryOptions({
    queryKey: ['indicateurs', SITUATION_COUNTS_KEY, params],
    queryFn: () => fetchIndicateurSituationCounts(params),
    staleTime: DEFAULT_STALE_TIME,
    // Le loader attend les compteurs : une erreur ne doit pas retenir la page derrière
    // plusieurs tentatives espacées. Une seule nouvelle tentative, puis le bloc l'annonce.
    retry: 1,
  })

// Les compteurs du bloc « En un coup d'œil » et les listes filtrées lisent la
// situation des indicateurs : une saisie qui la change (niveau de confiance publié,
// valeurs importées) les rend périmés comme les cartes. La liste complète de la palette
// (⌘K) ne porte pas la situation : on ne la recharge pas.
export const invalidateIndicateurSituations = (queryClient: QueryClient) =>
  queryClient.invalidateQueries({
    queryKey: ['indicateurs'],
    predicate: (query) => query.queryKey[1] !== ALL_INDICATEURS_KEY,
  })

// Attendu par le loader avec la liste, pour que la page s'affiche d'un coup ; un
// `prefetchQuery` ne lève pas : une erreur de calcul ne fait tomber que le bloc.
export const prefetchIndicateurSituationCounts = ({
  queryClient,
  query,
}: {
  queryClient: QueryClient
  query: CountIndicateurSituationsQuery
}) => queryClient.prefetchQuery(indicateurSituationCountsQueryOptions(query))

// Clé partielle de toutes les listes d'épinglés, quelle que soit la sélection.
export const indicateursEpinglesKey = ['indicateurs', { epingle: true }] as const

// Les épinglés tiennent sur une page : l'API borne leur nombre à l'ajout. On
// demande la page la plus grande plutôt que cette borne : un épinglé au-delà
// (accès retrouvé, ajouts simultanés) reste affiché et désépinglable. Comme
// « Mes indicateurs », la section ne garde que les indicateurs attribués : un
// épinglé dont l'attribution est retirée en sort. La sélection place les
// épinglés qu'elle concerne en tête, comme dans la liste.
export const indicateursEpinglesQueryOptions = ({
  individus,
}: {
  individus: ReadonlyArray<string>
}) =>
  indicateursQueryOptions({
    epingle: true,
    acces: 'attribue',
    pageSize: MAX_PAGE_SIZE,
    ...(individus.length > 0 ? { individus: [...individus] } : {}),
  })

export const loadIndicateursEpingles = ({
  queryClient,
  individus,
}: {
  queryClient: QueryClient
  individus: ReadonlyArray<string>
}) => queryClient.fetchQuery(indicateursEpinglesQueryOptions({ individus }))

/**
 * Toutes les pages d'indicateurs en une liste, pour un filtrage 100% client
 * (ex: command palette ⌘K). Cache dédié — pattern d'accès distinct des pages
 * liste paginées côté serveur.
 */
export const allIndicateursQueryOptions = () =>
  queryOptions({
    queryKey: ['indicateurs', ALL_INDICATEURS_KEY],
    queryFn: () => fetchAllPaginatedItems((cursor) => fetchIndicateurs({ cursor, pageSize: 100 })),
    staleTime: DEFAULT_STALE_TIME,
  })

export const loadAllIndicateurs = ({ queryClient }: { queryClient: QueryClient }) =>
  queryClient.ensureQueryData(allIndicateursQueryOptions())

export const loadIndicateurs = ({
  queryClient,
  query,
}: {
  queryClient: QueryClient
  query: ListIndicateursQuery
}) => queryClient.fetchQuery(indicateursQueryOptions(query))

export const indicateurQueryOptions = (id: string) =>
  queryOptions({
    queryKey: ['indicateur', id],
    queryFn: () => fetchIndicateurById(id),
    staleTime: DEFAULT_STALE_TIME,
  })

export const loadIndicateur = ({
  queryClient,
  indicateurId,
}: {
  queryClient: QueryClient
  indicateurId: string
}) => queryClient.fetchQuery(indicateurQueryOptions(indicateurId))

export const indicateurIndividusQueryOptions = (indicateurId: string) =>
  queryOptions({
    queryKey: ['indicateur', indicateurId, 'individus'],
    queryFn: () =>
      fetchAllPaginatedItems((cursor) =>
        fetchIndividusForIndicateur(indicateurId, cursor ? { cursor } : {}),
      ),
    staleTime: DEFAULT_STALE_TIME,
  })

// Sans modalité, la clé reste celle d'un indicateur sans axe : même cache, mêmes requêtes.
const modalitesKey = (modalites: ReadonlyArray<string>) =>
  modalites.length > 0 ? [{ modalites }] : []

export const indicateurValeursQueryOptions = (
  indicateurId: string,
  individuId: string,
  modalites: ReadonlyArray<string> = [],
) =>
  queryOptions({
    queryKey: ['indicateur', indicateurId, 'valeurs', individuId, ...modalitesKey(modalites)],
    queryFn: () =>
      fetchValeursForIndicateur(indicateurId, {
        individus: [individuId],
        dateTrunc: 'month',
        modalites: [...modalites],
      }),
    staleTime: DEFAULT_STALE_TIME,
  })

// Comparer les individus sur un axe déplié demande une lecture par modalité et par fratrie :
// plus de cent d'un coup. On n'en laisse partir que quelques-unes à la fois, les autres
// attendent leur tour, pour ne pas saturer l'API.
const MAX_CONCURRENT_INDIVIDUS_READS = 6
const individusReadSemaphore = new Semaphore(MAX_CONCURRENT_INDIVIDUS_READS)

// Les séries de plusieurs individus sur une même combinaison, en une lecture (au plus
// `MAX_INDIVIDUS_PAR_REQUETE` individus), sans les contributions des points calculés : pour des
// individus agrégés, elles pèsent bien plus que les séries elles-mêmes.
export const indicateurValeursOfIndividusQueryOptions = ({
  indicateurId,
  individuIds,
  modalites,
}: {
  indicateurId: string
  individuIds: ReadonlyArray<string>
  modalites: ReadonlyArray<string>
}) =>
  queryOptions({
    queryKey: [
      'indicateur',
      indicateurId,
      'valeurs-individus',
      individuIds.join(','),
      ...modalitesKey(modalites),
    ],
    queryFn: async () => {
      await individusReadSemaphore.acquire()
      try {
        return await fetchValeursByIndividu({
          indicateurId,
          params: { individus: [...individuIds], dateTrunc: 'month', modalites: [...modalites] },
        })
      } finally {
        individusReadSemaphore.release()
      }
    },
    retry: retryUnlessRefused,
    staleTime: DEFAULT_STALE_TIME,
  })

export const indicateurValeursByCombinaisonQueryOptions = ({
  indicateurId,
  individuId,
}: {
  indicateurId: string
  individuId: string
}) =>
  queryOptions({
    queryKey: ['indicateur', indicateurId, 'valeurs-par-combinaison', individuId],
    queryFn: () =>
      fetchValeursByCombinaison({
        indicateurId,
        params: { individu: individuId, dateTrunc: 'month' },
      }),
    // L'API refuse un indicateur à trop de combinaisons, ou dont la feature est inactive.
    retry: retryUnlessRefused,
    staleTime: DEFAULT_STALE_TIME,
  })

export const indicateurValeursRemarquablesQueryOptions = (
  indicateurId: string,
  referentielId: string,
  modalites: ReadonlyArray<string> = [],
) =>
  queryOptions({
    queryKey: [
      'indicateur',
      indicateurId,
      'valeurs-remarquables',
      referentielId,
      ...modalitesKey(modalites),
    ],
    queryFn: () =>
      fetchValeursRemarquablesForIndicateur(indicateurId, {
        referentiels: [referentielId],
        dateTrunc: 'month',
        modalites: [...modalites],
      }),
    staleTime: DEFAULT_STALE_TIME,
  })

export const indicateurSyntheseIndividuQueryOptions = (
  indicateurId: string,
  individuId: string,
  modalites: ReadonlyArray<string> = [],
) =>
  queryOptions({
    queryKey: [
      'indicateur',
      indicateurId,
      'synthese-individus',
      individuId,
      ...modalitesKey(modalites),
    ],
    queryFn: () =>
      fetchSyntheseIndividus(indicateurId, {
        individus: [individuId],
        dateTrunc: 'month',
        modalites: [...modalites],
      }),
    staleTime: DEFAULT_STALE_TIME,
  })

export const indicateurTauxProgressionQueryOptions = (indicateurId: string, individuId: string) =>
  queryOptions({
    queryKey: ['indicateur', indicateurId, 'taux-progression', individuId],
    queryFn: () => fetchTauxProgressionForIndicateur(indicateurId, { individus: [individuId] }),
    staleTime: DEFAULT_STALE_TIME,
  })

export const prefetchIndicateurValeursForIndividu = async ({
  queryClient,
  indicateurId,
  individuId,
  referentielId,
  modalites = [],
}: {
  queryClient: QueryClient
  indicateurId: string
  individuId: string
  referentielId: string
  modalites?: ReadonlyArray<string>
}): Promise<void> => {
  await Promise.all([
    queryClient.fetchQuery(indicateurValeursQueryOptions(indicateurId, individuId, modalites)),
    queryClient.fetchQuery(
      indicateurValeursRemarquablesQueryOptions(indicateurId, referentielId, modalites),
    ),
    queryClient.fetchQuery(
      indicateurSyntheseIndividuQueryOptions(indicateurId, individuId, modalites),
    ),
    queryClient.fetchQuery(indicateurTauxProgressionQueryOptions(indicateurId, individuId)),
    queryClient.fetchQuery(
      latestTauxProgressionQueryOptions({ individus: [individuId], indicateurId }),
    ),
  ])
}
