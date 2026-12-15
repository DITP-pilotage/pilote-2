import { type ErrorApiModel, errorApiModelSchema } from '@pilote/kpilote-shared/error'
import { HTTPError } from 'ky'

// L'erreur métier renvoyée par l'API (code, message en français), ou `undefined`
// pour une erreur réseau ou une réponse qui n'en porte pas.
export const apiErrorOf = (error: unknown): ErrorApiModel | undefined => {
  if (!(error instanceof HTTPError)) return undefined
  return errorApiModelSchema.safeParse(error.data).data
}

const MAX_RETRIES = 3

// Pour l'option `retry` d'une lecture : un refus de l'API (4xx) est définitif, le rejouer ne
// fait que retarder son message. Une panne réseau ou une erreur serveur se rejoue.
export const retryUnlessRefused = (failureCount: number, error: Error): boolean => {
  if (error instanceof HTTPError && error.response.status < 500) return false
  return failureCount < MAX_RETRIES
}

// Pour une lecture que le loader attend : une erreur ne retient pas la page derrière
// plusieurs tentatives espacées.
export const retryOnceUnlessRefused = (failureCount: number, error: Error): boolean =>
  failureCount < 1 && retryUnlessRefused(failureCount, error)
