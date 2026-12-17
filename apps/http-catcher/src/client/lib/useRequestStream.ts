import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useState } from 'react'

import { appendLiveRequest } from '@/client/lib/liveRequests'
import { reloadHistory } from '@/client/lib/reloadHistory'
import { liveRequestsQueryOptions, sourcesQueryOptions } from '@/client/queries/requests'
import { type CapturedRequestView, capturedRequestViewSchema } from '@/shared/capturedRequest'

export type StreamStatus = 'live' | 'disconnected'

const STREAM_URL = '/api/requests/stream'
const REQUEST_EVENT = 'request'

const parseIncoming = (event: MessageEvent<unknown>): CapturedRequestView | undefined => {
  if (typeof event.data !== 'string') return undefined
  try {
    return capturedRequestViewSchema.safeParse(JSON.parse(event.data)).data
  } catch {
    return undefined
  }
}

/** Ouvre le flux en direct et range chaque requête reçue dans le tampon des requêtes en direct. */
export const useRequestStream = (): StreamStatus => {
  const queryClient = useQueryClient()
  const [status, setStatus] = useState<StreamStatus>('disconnected')

  useEffect(() => {
    const stream = new EventSource(STREAM_URL)

    const onOpen = (): void => {
      setStatus('live')
      // À chaque ouverture, première comprise : une requête a pu être captée avant que le flux
      // soit abonné, pendant la première lecture de l'historique ou pendant une coupure.
      void reloadHistory(queryClient)
    }

    const onError = (): void => {
      setStatus('disconnected')
    }

    const onRequest = (event: MessageEvent<unknown>): void => {
      const incoming = parseIncoming(event)
      if (!incoming) return

      queryClient.setQueryData(liveRequestsQueryOptions().queryKey, (live = []) =>
        appendLiveRequest({ live, incoming }),
      )

      const knownSources = queryClient.getQueryData(sourcesQueryOptions().queryKey) ?? []
      if (!knownSources.includes(incoming.source)) {
        void queryClient.invalidateQueries({ queryKey: sourcesQueryOptions().queryKey })
      }
    }

    stream.addEventListener('open', onOpen)
    stream.addEventListener('error', onError)
    stream.addEventListener(REQUEST_EVENT, onRequest)

    return () => {
      stream.close()
    }
  }, [queryClient])

  return status
}
