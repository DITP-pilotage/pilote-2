import { useMutation, useQueryClient } from '@tanstack/react-query'

import { deleteRequests } from '@/client/api/requests'
import { REQUESTS_KEY, SOURCES_KEY } from '@/client/queries/requests'

export const useClearRequests = () => {
  const queryClient = useQueryClient()

  return useMutation({
    mutationFn: deleteRequests,
    onSuccess: async () => {
      await Promise.all([
        queryClient.invalidateQueries({ queryKey: [REQUESTS_KEY] }),
        queryClient.invalidateQueries({ queryKey: [SOURCES_KEY] }),
      ])
    },
  })
}
