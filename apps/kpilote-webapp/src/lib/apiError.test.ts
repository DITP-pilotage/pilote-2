import { http, HttpResponse } from 'msw'
import { describe, expect, it } from 'vitest'

import { pinIndicateur } from '@/api/indicateurs'
import { apiErrorOf, retryOnceUnlessRefused, retryUnlessRefused } from '@/lib/apiError'
import { apiUrl, server } from '@/tests/server'

const errorOfPin = async (): Promise<unknown> =>
  pinIndicateur('IND-1').then(
    () => undefined,
    (error: unknown) => error,
  )

describe('apiErrorOf', () => {
  it('lit le code et le message d’une erreur métier de l’API', async () => {
    server.use(
      http.put(apiUrl('/indicateurs/IND-1/epingle'), () =>
        HttpResponse.json(
          {
            code: 'LIMITE_EPINGLES_ATTEINTE',
            message: 'Vous avez déjà épinglé 20 indicateurs.',
            details: { limite: 20 },
          },
          { status: 409 },
        ),
      ),
    )

    expect(apiErrorOf(await errorOfPin())).toEqual({
      code: 'LIMITE_EPINGLES_ATTEINTE',
      message: 'Vous avez déjà épinglé 20 indicateurs.',
      details: { limite: 20 },
    })
  })

  it('renvoie undefined pour une réponse sans erreur métier', async () => {
    server.use(
      http.put(apiUrl('/indicateurs/IND-1/epingle'), () => new HttpResponse(null, { status: 502 })),
    )

    expect(apiErrorOf(await errorOfPin())).toBeUndefined()
  })

  it('renvoie undefined pour une erreur qui ne vient pas de l’API', () => {
    expect(apiErrorOf(new Error('réseau'))).toBeUndefined()
  })
})

const errorOfStatus = async (status: number): Promise<Error> => {
  server.use(
    http.put(apiUrl('/indicateurs/IND-1/epingle'), () => new HttpResponse(null, { status })),
  )
  const error = await errorOfPin()
  if (error instanceof Error) return error
  throw new Error('La requête aurait dû échouer.')
}

describe('retryUnlessRefused', () => {
  it('ne rejoue pas un refus de l’API', async () => {
    expect(retryUnlessRefused(0, await errorOfStatus(400))).toBe(false)
    expect(retryUnlessRefused(0, await errorOfStatus(404))).toBe(false)
  })

  it('rejoue trois fois une erreur serveur ou une panne réseau', async () => {
    const serverError = await errorOfStatus(502)

    expect(retryUnlessRefused(0, serverError)).toBe(true)
    expect(retryUnlessRefused(2, serverError)).toBe(true)
    expect(retryUnlessRefused(3, serverError)).toBe(false)
    expect(retryUnlessRefused(0, new TypeError('Failed to fetch'))).toBe(true)
  })
})

describe('retryOnceUnlessRefused', () => {
  it('ne rejoue pas un refus de l’API', async () => {
    expect(retryOnceUnlessRefused(0, await errorOfStatus(403))).toBe(false)
  })

  it('rejoue une seule fois une erreur serveur', async () => {
    const serverError = await errorOfStatus(502)

    expect(retryOnceUnlessRefused(0, serverError)).toBe(true)
    expect(retryOnceUnlessRefused(1, serverError)).toBe(false)
  })
})
