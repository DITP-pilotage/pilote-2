import { useMutation, useQueryClient } from '@tanstack/react-query'

import { deleteRequests } from '@/client/api/requests'
import { removeLiveRequests } from '@/client/lib/liveRequests'
import { liveRequestsQueryOptions, REQUESTS_KEY, SOURCES_KEY } from '@/client/queries/requests'
import { STATS_KEY } from '@/client/queries/stats'

export const useClearRequests = () => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: deleteRequests,
    onSuccess: async (_data, { source }) => {
      queryClient.setQueryData(liveRequestsQueryOptions().queryKey, (live = []) =>
        removeLiveRequests({ live, source }),
      )
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: [REQUESTS_KEY] }),
        queryClient.invalidateQueries({ queryKey: [SOURCES_KEY] }),
        queryClient.invalidateQueries({ queryKey: [STATS_KEY] }),
      ])
    },
  })
}
