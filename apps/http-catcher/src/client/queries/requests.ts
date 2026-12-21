import { queryOptions } from '@tanstack/react-query'

import { fetchRequests, fetchSources } from '@/client/api/requests'
import type { RequestFilters } from '@/client/lib/requestFilters'
import type { CapturedRequestView } from '@/shared/capturedRequest'

export const REQUESTS_KEY = 'requests'
export const SOURCES_KEY = 'sources'
export const LIVE_REQUESTS_KEY = 'live-requests'

// Historique lu en base. Le flux en direct le complète : pas de rechargement au retour sur
// l'onglet. Le cache d'un filtre quitté est jeté aussitôt, pour qu'y revenir relise la base.
export const requestsQueryOptions = (filters: RequestFilters) =>
  queryOptions({
    queryKey: [REQUESTS_KEY, filters.source ?? null, filters.action, filters.range] as const,
    queryFn: () => fetchRequests(filters),
    staleTime: Infinity,
    gcTime: 0,
  })

export const sourcesQueryOptions = () =>
  queryOptions({
    queryKey: [SOURCES_KEY] as const,
    queryFn: fetchSources,
    staleTime: Infinity,
  })

// Tampon des requêtes reçues par le flux, toutes sources. Ce n'est pas une lecture réseau : le
// cache sert de magasin, rempli par `useRequestStream`, et `queryFn` n'est jamais appelée.
export const liveRequestsQueryOptions = () =>
  queryOptions({
    queryKey: [LIVE_REQUESTS_KEY] as const,
    queryFn: (): CapturedRequestView[] => [],
    initialData: (): CapturedRequestView[] => [],
    staleTime: Infinity,
    gcTime: Infinity,
  })
