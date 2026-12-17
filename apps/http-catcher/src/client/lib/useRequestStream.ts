import { useQueryClient } from '@tanstack/react-query'
import { useEffect, useRef, useState } from 'react'

import { mergeLiveRequest } from '@/client/lib/liveRequests'
import { REQUESTS_KEY, requestsQueryOptions, sourcesQueryOptions } from '@/client/queries/requests'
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

/** Ouvre le flux en direct et range chaque requête reçue dans le cache de la liste affichée. */
export const useRequestStream = ({ source }: { source: string | undefined }): StreamStatus => {
  const queryClient = useQueryClient()
  const [status, setStatus] = useState<StreamStatus>('disconnected')
  // Le flux reste ouvert quand le filtre change : il lit le filtre courant par cette référence.
  const sourceRef = useRef(source)

  useEffect(() => {
    sourceRef.current = source
  }, [source])

  useEffect(() => {
    const stream = new EventSource(STREAM_URL)
    let hasDropped = false

    const onOpen = (): void => {
      setStatus('live')
      // Des requêtes ont pu arriver pendant la coupure : on relit l'historique.
      if (hasDropped) void queryClient.invalidateQueries({ queryKey: [REQUESTS_KEY] })
      hasDropped = false
    }

    const onError = (): void => {
      hasDropped = true
      setStatus('disconnected')
    }

    const onRequest = (event: MessageEvent<unknown>): void => {
      const incoming = parseIncoming(event)
      if (!incoming) return

      const currentSource = sourceRef.current
      const { queryKey } = requestsQueryOptions({ source: currentSource })
      const current = queryClient.getQueryData(queryKey)
      if (current === undefined) {
        // L'historique est encore en chargement : on le relance pour qu'il contienne cette requête.
        void queryClient.invalidateQueries({ queryKey })
      } else {
        queryClient.setQueryData(
          queryKey,
          mergeLiveRequest({ current, incoming, source: currentSource }),
        )
      }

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
