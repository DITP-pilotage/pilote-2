import { queryOptions } from '@tanstack/react-query'

import { fetchRequests, fetchSources } from '@/client/api/requests'

export const REQUESTS_KEY = 'requests'
export const SOURCES_KEY = 'sources'

// Le flux en direct tient le cache à jour : pas de rechargement au retour sur l'onglet. Le
// cache d'un filtre quitté est jeté aussitôt, pour qu'y revenir relise la base au lieu
// d'afficher une liste où manquent les requêtes arrivées entre-temps.
export const requestsQueryOptions = ({ source }: { source: string | undefined }) =>
  queryOptions({
    queryKey: [REQUESTS_KEY, source ?? null] as const,
    queryFn: () => fetchRequests({ source }),
    staleTime: Infinity,
    gcTime: 0,
  })

export const sourcesQueryOptions = () =>
  queryOptions({
    queryKey: [SOURCES_KEY] as const,
    queryFn: fetchSources,
    staleTime: Infinity,
  })
