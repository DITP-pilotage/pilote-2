import type { Hono } from 'hono'

import { type Broadcaster, createBroadcaster } from '@/server/broadcaster'
import { createApp } from '@/server/createApp'
import { type CapturedRequestRepository, createInMemoryRepository } from '@/server/repository'
import {
  type CapturedRequest,
  type CapturedRequestView,
  capturedRequestViewListSchema,
  capturedRequestViewSchema,
} from '@/shared/capturedRequest'
import { MAX_BODY_BYTES } from '@/shared/limits'
import { statsSchema } from '@/shared/stats'

const PPG_ORIGIN = 'https://pilote.modernisation.localhost'

type Setup = { app: Hono; repository: CapturedRequestRepository; broadcaster: Broadcaster }

const setup = (overrides: Partial<CapturedRequestRepository> = {}): Setup => {
  const repository = { ...createInMemoryRepository(), ...overrides }
  const broadcaster = createBroadcaster()
  return { app: createApp({ repository, broadcaster }), repository, broadcaster }
}

const listAll = (repository: CapturedRequestRepository): Promise<CapturedRequest[]> =>
  repository.list({
    source: undefined,
    category: undefined,
    action: undefined,
    from: undefined,
    to: undefined,
    limit: 100,
  })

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
        duplicateOf: null,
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

  it("marque doublon un envoi identique reçu aussitôt, à l'anti-cache près", async () => {
    const { app, repository } = setup()

    await app.request('/in/ppg/matomo.php?rec=1&e_c=a&e_a=b&rand=1', { method: 'POST' })
    await app.request('/in/ppg/matomo.php?rec=1&e_c=a&e_a=b&rand=2', { method: 'POST' })

    const [second, first] = await listAll(repository)
    expect(first?.duplicateOf).toBeNull()
    expect(second?.duplicateOf).toBe(first?.id)
  })

  it('enregistre une requête à la fois, pour que deux jumelles arrivées ensemble se voient', async () => {
    const memory = createInMemoryRepository()
    let running = 0
    let maxRunning = 0
    const { app } = setup({
      insert: async (request) => {
        running += 1
        maxRunning = Math.max(maxRunning, running)
        await new Promise((resolve) => setTimeout(resolve, 5))
        const stored = await memory.insert(request)
        running -= 1
        return stored
      },
    })

    await Promise.all([
      app.request('/in/ppg/matomo.php?rec=1', { method: 'POST' }),
      app.request('/in/ppg/matomo.php?rec=1', { method: 'POST' }),
      app.request('/in/ppg/matomo.php?rec=1', { method: 'POST' }),
    ])

    expect(maxRunning).toBe(1)
  })

  it("continue d'enregistrer après une écriture en échec", async () => {
    vi.spyOn(console, 'error').mockImplementation(() => {})
    const memory = createInMemoryRepository()
    let calls = 0
    const { app } = setup({
      insert: (request) => {
        calls += 1
        return calls === 1 ? Promise.reject(new Error('base éteinte')) : memory.insert(request)
      },
    })

    const failed = await app.request('/in/ppg/a', { method: 'POST' })
    const stored = await app.request('/in/ppg/a', { method: 'POST' })

    expect([failed.status, stored.status]).toEqual([500, 204])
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

const REQUEST_EVENT = /event: request\ndata: (.*)\n\n/

const readRequestEvent = async (
  reader: ReadableStreamDefaultReader<Uint8Array>,
): Promise<string> => {
  const decoder = new TextDecoder()
  let received = ''
  for (;;) {
    const match = REQUEST_EVENT.exec(received)
    if (match?.[1] !== undefined) return match[1]
    const { done, value } = await reader.read()
    if (done) throw new Error('flux fermé avant la requête attendue')
    received += decoder.decode(value, { stream: true })
  }
}

const rejectAfter = (delayMs: number): Promise<never> =>
  new Promise((_resolve, reject) => {
    setTimeout(() => reject(new Error(`rien reçu en ${delayMs} ms`)), delayMs)
  })

describe("API de l'écran", () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it("liste les requêtes les plus récentes d'abord, décodées", async () => {
    const { app } = setup()
    await app.request('/in/ppg/a')
    await app.request('/in/kpilote/matomo.php?rec=1', { method: 'POST' })

    const response = await app.request('/api/requests')

    expect(response.status).toBe(200)
    const views = capturedRequestViewListSchema.parse(await response.json())
    expect(views).toEqual([
      expect.objectContaining({
        source: 'kpilote',
        decoded: expect.objectContaining({ kind: 'matomo-page-view' }),
      }),
      expect.objectContaining({ source: 'ppg', decoded: { kind: 'raw' } }),
    ])
  })

  it('filtre par source', async () => {
    const { app } = setup()
    await app.request('/in/ppg/a')
    await app.request('/in/kpilote/b')

    const response = await app.request('/api/requests?source=ppg')

    expect(await response.json()).toEqual([expect.objectContaining({ source: 'ppg', path: '/a' })])
  })

  it("filtre par catégorie et action d'événement", async () => {
    const { app } = setup()
    await app.request('/in/ppg/matomo.php?rec=1&e_c=assistant_ia&e_a=ouvrir', { method: 'POST' })
    await app.request('/in/ppg/matomo.php?rec=1&e_c=assistant_ia&e_a=fermer', { method: 'POST' })

    const response = await app.request('/api/requests?category=assistant_ia&action=fermer')

    expect(await response.json()).toEqual([
      expect.objectContaining({ decoded: expect.objectContaining({ action: 'fermer' }) }),
    ])
  })

  it('filtre par intervalle de réception', async () => {
    const { app } = setup()
    await app.request('/in/ppg/a')

    const past = await app.request(
      '/api/requests?from=2000-01-01T00:00:00Z&to=2000-01-01T00:00:05Z',
    )
    const around = await app.request(
      '/api/requests?from=2000-01-01T00:00:00Z&to=2999-01-01T00:00:00Z',
    )

    expect(await past.json()).toEqual([])
    expect(await around.json()).toEqual([expect.objectContaining({ path: '/a' })])
  })

  it('refuse un intervalle illisible', async () => {
    const { app } = setup()

    const response = await app.request('/api/requests?from=hier')

    expect(response.status).toBe(400)
  })

  it('compte les requêtes de la fenêtre par type, source et action', async () => {
    const { app } = setup()
    await app.request('/in/ppg/matomo.php?rec=1&e_c=assistant_ia&e_a=ouvrir', { method: 'POST' })
    await app.request('/in/ppg/matomo.php?rec=1&e_c=assistant_ia&e_a=ouvrir', { method: 'POST' })
    await app.request('/in/kpilote/matomo.php?rec=1&action_name=Accueil', { method: 'POST' })
    await app.request('/in/essai/v3/smtp/email', { method: 'POST' })

    const response = await app.request('/api/stats')

    expect(response.status).toBe(200)
    expect(statsSchema.parse(await response.json())).toMatchObject({
      window: '5m',
      totals: { requests: 4, events: 2, pageViews: 1, others: 1, duplicates: 1 },
      lastMinute: 4,
      topActions: [{ category: 'assistant_ia', action: 'ouvrir', count: 2 }],
      sources: [
        { source: 'ppg', count: 2 },
        { source: 'essai', count: 1 },
        { source: 'kpilote', count: 1 },
      ],
      truncated: false,
    })
  })

  it('compte une seule source sur la fenêtre demandée', async () => {
    const { app } = setup()
    await app.request('/in/ppg/a')
    await app.request('/in/kpilote/b')

    const response = await app.request('/api/stats?source=ppg&window=24h')

    expect(statsSchema.parse(await response.json())).toMatchObject({
      window: '24h',
      bucketSeconds: 900,
      totals: { requests: 1 },
    })
  })

  it('refuse une fenêtre inconnue', async () => {
    const { app } = setup()

    const response = await app.request('/api/stats?window=1an')

    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ message: 'Paramètres invalides.' })
  })

  it('borne le nombre de lignes', async () => {
    const { app } = setup()
    await app.request('/in/ppg/a')
    await app.request('/in/ppg/b')
    await app.request('/in/ppg/c')

    const response = await app.request('/api/requests?limit=2')

    expect(await response.json()).toEqual([
      expect.objectContaining({ path: '/c' }),
      expect.objectContaining({ path: '/b' }),
    ])
  })

  it.each(['0', '501', 'abc'])('refuse limit=%s', async (limit) => {
    const { app } = setup()

    const response = await app.request(`/api/requests?limit=${limit}`)

    expect(response.status).toBe(400)
    expect(await response.json()).toEqual({ message: 'Paramètres invalides.' })
  })

  it('refuse un filtre de source invalide', async () => {
    const { app } = setup()

    const response = await app.request('/api/requests?source=A_B')

    expect(response.status).toBe(400)
  })

  it('liste les sources triées', async () => {
    const { app } = setup()
    await app.request('/in/ppg/x')
    await app.request('/in/brevo/x')

    const response = await app.request('/api/sources')

    expect(await response.json()).toEqual(['brevo', 'ppg'])
  })

  it('vide une source', async () => {
    const { app, repository } = setup()
    await app.request('/in/ppg/x')
    await app.request('/in/brevo/x')

    const response = await app.request('/api/requests?source=ppg', { method: 'DELETE' })

    expect(response.status).toBe(204)
    expect(await listAll(repository)).toEqual([expect.objectContaining({ source: 'brevo' })])
  })

  it('vide tout sans filtre', async () => {
    const { app, repository } = setup()
    await app.request('/in/ppg/x')
    await app.request('/in/brevo/x')

    const response = await app.request('/api/requests', { method: 'DELETE' })

    expect(response.status).toBe(204)
    expect(await listAll(repository)).toEqual([])
  })

  it("n'ouvre pas l'API aux autres origines", async () => {
    const { app } = setup()

    const response = await app.request('/api/requests', {
      headers: { Origin: 'https://autre.localhost' },
    })

    expect(response.headers.get('access-control-allow-origin')).toBeNull()
  })

  it('répond 500 quand la lecture échoue', async () => {
    const logError = vi.spyOn(console, 'error').mockImplementation(() => {})
    const { app } = setup({ list: () => Promise.reject(new Error('base éteinte')) })

    const response = await app.request('/api/requests')

    expect(response.status).toBe(500)
    expect(await response.json()).toEqual({ message: 'La base du catcher ne répond pas.' })
    expect(logError).toHaveBeenCalled()
  })

  it('pousse chaque requête captée dans le flux', async () => {
    const { app } = setup()
    const response = await app.request('/api/requests/stream')
    expect(response.headers.get('content-type')).toMatch(/^text\/event-stream/)
    const reader = response.body?.getReader()
    if (!reader) throw new Error('flux sans corps')

    await app.request('/in/ppg/matomo.php?rec=1&e_c=a&e_a=b', { method: 'POST' })
    const data = await Promise.race([readRequestEvent(reader), rejectAfter(1000)])
    await reader.cancel()

    expect(capturedRequestViewSchema.parse(JSON.parse(data))).toEqual(
      expect.objectContaining({
        source: 'ppg',
        decoded: expect.objectContaining({ kind: 'matomo-event' }),
      }),
    )
  })
})
