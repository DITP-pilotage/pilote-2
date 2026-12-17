import type { QueryClient } from '@tanstack/react-query'

import { REQUESTS_KEY } from '@/client/queries/requests'

/**
 * Relit l'historique en base. Une lecture encore en cours est d'abord annulée : sans cela,
 * `invalidateQueries` rendrait la promesse de cette lecture, partie avant l'ouverture du flux,
 * et une requête captée entre les deux n'apparaîtrait ni dans l'historique ni dans le direct.
 */
export const reloadHistory = async (queryClient: QueryClient): Promise<void> => {
  await queryClient.cancelQueries({ queryKey: [REQUESTS_KEY] })
  await queryClient.invalidateQueries({ queryKey: [REQUESTS_KEY] })
}
