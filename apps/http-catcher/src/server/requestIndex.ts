import { createHash } from 'node:crypto'

import type { CapturedRequest } from '@/shared/capturedRequest'
import { decodeRequest } from '@/shared/decodeRequest'
import type { RequestKind } from '@/shared/stats'

/**
 * Ce qu'on enregistre à côté d'une requête pour compter et filtrer en base sans la redécoder :
 * son type, la catégorie et l'action d'un événement, et une empreinte qui reconnaît un doublon.
 */
export type RequestIndex = {
  kind: RequestKind
  category: string | null
  action: string | null
  fingerprint: string
}

type IndexableRequest = Pick<
  CapturedRequest,
  'source' | 'method' | 'path' | 'queryString' | 'headers' | 'body'
>

// Paramètres qui changent à chaque envoi sans rien dire de son contenu : l'anti-cache de
// Matomo et l'heure locale du tracker officiel. Deux envois jumeaux ne diffèrent que par eux.
const VOLATILE_PARAMS = new Set(['rand', 'h', 'm', 's', 'cdt'])

const stableParamsOf = (queryString: string): string[][] =>
  [...new URLSearchParams(queryString)].filter(([key]) => !VOLATILE_PARAMS.has(key))

const fingerprintOf = (request: IndexableRequest): string =>
  createHash('sha256')
    .update(
      JSON.stringify([
        request.source,
        request.method,
        request.path,
        stableParamsOf(request.queryString),
        request.body,
      ]),
    )
    .digest('hex')

export const buildRequestIndex = (request: IndexableRequest): RequestIndex => {
  const decoded = decodeRequest(request)
  const isEvent = decoded.kind === 'matomo-event'

  return {
    kind: decoded.kind,
    category: isEvent ? decoded.category : null,
    action: isEvent ? decoded.action : null,
    fingerprint: fingerprintOf(request),
  }
}
