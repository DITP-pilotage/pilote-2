import type { Hono } from 'hono'

import { type Broadcaster, createBroadcaster } from '@/server/broadcaster'
import { createApp } from '@/server/createApp'
import { type CapturedRequestRepository, createInMemoryRepository } from '@/server/repository'
import type { CapturedRequest, CapturedRequestView } from '@/shared/capturedRequest'
import { MAX_BODY_BYTES } from '@/shared/limits'

const PPG_ORIGIN = 'https://pilote.modernisation.localhost'

type Setup = { app: Hono; repository: CapturedRequestRepository; broadcaster: Broadcaster }

const setup = (overrides: Partial<CapturedRequestRepository> = {}): Setup => {
  const repository = { ...createInMemoryRepository(), ...overrides }
  const broadcaster = createBroadcaster()
  return { app: createApp({ repository, broadcaster }), repository, broadcaster }
}

const listAll = (repository: CapturedRequestRepository): Promise<CapturedRequest[]> =>
  repository.list({ source: undefined, limit: 100 })

describe('réception sous /in', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('enregistre une requête et répond 204', async () => {
    const { app, repository } = setup()

    const response = await app.request('/in/ppg/matomo.php?rec=1&e_c=a', {
      method: 'POST',
      headers: { Origin: PPG_ORIGIN },
    })

    expect(response.status).toBe(204)
    expect(await listAll(repository)).toEqual([
      {
        id: expect.any(String),
        receivedAt: expect.any(String),
        source: 'ppg',
        method: 'POST',
        path: '/matomo.php',
        queryString: 'rec=1&e_c=a',
        headers: expect.objectContaining({ origin: PPG_ORIGIN }),
        body: null,
        bodyTruncated: false,
      },
    ])
  })

  it("renvoie l'origine appelante avec les credentials", async () => {
    const { app } = setup()

    const response = await app.request('/in/ppg/matomo.php', {
      method: 'POST',
      headers: { Origin: PPG_ORIGIN },
    })

    expect(response.headers.get('access-control-allow-origin')).toBe(PPG_ORIGIN)
    expect(response.headers.get('access-control-allow-credentials')).toBe('true')
    expect(response.headers.get('vary')).toBe('Origin')
  })

  it('enregistre le chemin « / » quand rien ne suit la source', async () => {
    const { app, repository } = setup()

    await app.request('/in/ppg')

    expect(await listAll(repository)).toEqual([
      expect.objectContaining({ source: 'ppg', method: 'GET', path: '/', queryString: '' }),
    ])
  })

  it.each(['GET', 'POST', 'PUT', 'PATCH', 'DELETE'])('accepte la méthode %s', async (method) => {
    const { app, repository } = setup()

    const response = await app.request('/in/ppg/ressource', { method })

    expect(response.status).toBe(204)
    expect(await listAll(repository)).toEqual([
      expect.objectContaining({ method, path: '/ressource' }),
    ])
  })

  it('enregistre le corps en texte', async () => {
    const { app, repository } = setup()

    await app.request('/in/brevo/v3/smtp/email', { method: 'POST', body: '{"a":1}' })

    expect(await listAll(repository)).toEqual([
      expect.objectContaining({ body: '{"a":1}', bodyTruncated: false }),
    ])
  })

  it('coupe un corps au-delà de 1 Mo', async () => {
    const { app, repository } = setup()

    await app.request('/in/ppg/gros', { method: 'POST', body: 'a'.repeat(MAX_BODY_BYTES + 10) })

    const [stored] = await listAll(repository)
    expect(stored?.body).toHaveLength(MAX_BODY_BYTES)
    expect(stored?.bodyTruncated).toBe(true)
  })

  it("retire les octets nuls d'un corps", async () => {
    const { app, repository } = setup()

    await app.request('/in/ppg/binaire', { method: 'POST', body: 'a\u0000b' })

    expect(await listAll(repository)).toEqual([expect.objectContaining({ body: 'ab' })])
  })

  it("masque les en-têtes sensibles avant l'écriture", async () => {
    const { app, repository } = setup()

    await app.request('/in/brevo/v3/smtp/email', {
      method: 'POST',
      headers: { Authorization: 'Bearer secret', 'api-key': 'xkeysib-1' },
    })

    expect(await listAll(repository)).toEqual([
      expect.objectContaining({
        headers: expect.objectContaining({ authorization: '***', 'api-key': '***' }),
      }),
    ])
  })

  it("répond à une pré-requête CORS sans l'enregistrer", async () => {
    const { app, repository } = setup()

    const response = await app.request('/in/ppg/matomo.php', {
      method: 'OPTIONS',
      headers: {
        Origin: PPG_ORIGIN,
        'Access-Control-Request-Method': 'POST',
        'Access-Control-Request-Headers': 'content-type',
      },
    })

    expect(response.status).toBe(204)
    expect(response.headers.get('access-control-allow-origin')).toBe(PPG_ORIGIN)
    expect(response.headers.get('access-control-allow-methods')).toBe('POST')
    expect(response.headers.get('access-control-allow-headers')).toBe('content-type')
    expect(await listAll(repository)).toEqual([])
  })

  it("enregistre un OPTIONS qui n'est pas une pré-requête", async () => {
    const { app, repository } = setup()

    await app.request('/in/ppg/ressource', { method: 'OPTIONS' })

    expect(await listAll(repository)).toEqual([expect.objectContaining({ method: 'OPTIONS' })])
  })

  it.each(['/in/PPG/x', '/in/a_b/x', '/in/a.b/x'])(
    'refuse la source invalide de %s sans rien enregistrer',
    async (path) => {
      const { app, repository } = setup()

      const response = await app.request(path, { method: 'POST' })

      expect(response.status).toBe(404)
      expect(await response.json()).toEqual({ message: 'Source invalide.' })
      expect(await listAll(repository)).toEqual([])
    },
  )

  it('diffuse la requête décodée', async () => {
    const { app, broadcaster } = setup()
    const received: CapturedRequestView[] = []
    broadcaster.subscribe((view) => received.push(view))

    await app.request('/in/ppg/matomo.php?rec=1&e_c=a&e_a=b', { method: 'POST' })

    expect(received).toEqual([
      expect.objectContaining({
        source: 'ppg',
        decoded: expect.objectContaining({ kind: 'matomo-event', category: 'a', action: 'b' }),
      }),
    ])
  })

  it("répond 500 quand l'écriture échoue", async () => {
    const logError = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { app, broadcaster } = setup({
      insert: () => Promise.reject(new Error('base éteinte')),
    })
    const received: CapturedRequestView[] = []
    broadcaster.subscribe((view) => received.push(view))

    const response = await app.request('/in/ppg/matomo.php?rec=1', { method: 'POST' })

    expect(response.status).toBe(500)
    expect(await response.json()).toEqual({ message: "La requête n'a pas pu être enregistrée." })
    expect(received).toEqual([])
    expect(logError).toHaveBeenCalled()
  })
})
