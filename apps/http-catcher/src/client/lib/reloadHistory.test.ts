import { QueryClient, QueryObserver } from '@tanstack/react-query'

import { reloadHistory } from '@/client/lib/reloadHistory'
import { REQUESTS_KEY } from '@/client/queries/requests'

describe('reloadHistory', () => {
  it("relance une lecture de l'historique encore en cours, qui a pu partir trop tôt", async () => {
    const queryClient = new QueryClient()
    const resolvers: Array<(rows: string[]) => void> = []
    const queryFn = vi.fn(
      () =>
        new Promise<string[]>((resolve) => {
          resolvers.push(resolve)
        }),
    )
    const observer = new QueryObserver(queryClient, { queryKey: [REQUESTS_KEY, null], queryFn })
    const unsubscribe = observer.subscribe(() => {})
    expect(queryFn).toHaveBeenCalledTimes(1)

    const reloaded = reloadHistory(queryClient)
    await vi.waitFor(() => expect(queryFn).toHaveBeenCalledTimes(2))
    resolvers[0]?.(['lecture partie trop tôt'])
    resolvers[1]?.(['lecture relancée'])
    await reloaded

    expect(queryClient.getQueryData([REQUESTS_KEY, null])).toEqual(['lecture relancée'])
    unsubscribe()
  })

  it('relit un historique déjà chargé', async () => {
    const queryClient = new QueryClient()
    const queryFn = vi.fn().mockResolvedValueOnce(['ancien']).mockResolvedValueOnce(['nouveau'])
    const observer = new QueryObserver(queryClient, { queryKey: [REQUESTS_KEY, null], queryFn })
    const unsubscribe = observer.subscribe(() => {})
    await vi.waitFor(() =>
      expect(queryClient.getQueryData([REQUESTS_KEY, null])).toEqual(['ancien']),
    )

    await reloadHistory(queryClient)

    expect(queryClient.getQueryData([REQUESTS_KEY, null])).toEqual(['nouveau'])
    unsubscribe()
  })
})
