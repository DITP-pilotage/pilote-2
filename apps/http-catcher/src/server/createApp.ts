import { type Context, Hono } from 'hono'
import { streamSSE } from 'hono/streaming'
import { z } from 'zod'

import type { Broadcaster } from '@/server/broadcaster'
import { redactHeaders } from '@/server/redactHeaders'
import type { CapturedRequestRepository, NewCapturedRequest } from '@/server/repository'
import { buildRequestIndex } from '@/server/requestIndex'
import type { CapturedRequest } from '@/shared/capturedRequest'
import { toView } from '@/shared/decodeRequest'
import { DEFAULT_LIMIT, MAX_BODY_BYTES, MAX_LIMIT, SOURCE_PATTERN } from '@/shared/limits'
import { buildStats, DEFAULT_STATS_WINDOW, STATS_WINDOWS, windowStart } from '@/shared/stats'

const INVALID_SOURCE_MESSAGE = 'Source invalide.'
const CAPTURE_FAILED_MESSAGE = "La requête n'a pas pu être enregistrée."
const INVALID_QUERY_MESSAGE = 'Paramètres invalides.'
const DATABASE_DOWN_MESSAGE = 'La base du catcher ne répond pas.'
const UNEXPECTED_ERROR_MESSAGE = 'Erreur inattendue.'

// Le proxy local coupe une connexion restée muette : un battement la garde ouverte.
const STREAM_PING_MS = 25_000

const sourceFilterSchema = z.string().regex(SOURCE_PATTERN).optional()

// Réécrite au format de la base (`2026-12-21T12:00:05.000Z`) : deux dates ISO de précisions
// différentes ne se comparent pas comme des chaînes.
const instantSchema = z.iso
  .datetime()
  .transform((value) => new Date(value).toISOString())
  .optional()

const listQuerySchema = z.object({
  source: sourceFilterSchema,
  category: z.string().min(1).optional(),
  action: z.string().min(1).optional(),
  from: instantSchema,
  to: instantSchema,
  limit: z.coerce.number().int().min(1).max(MAX_LIMIT).default(DEFAULT_LIMIT),
})

const statsQuerySchema = z.object({
  source: sourceFilterSchema,
  window: z.enum(STATS_WINDOWS).default(DEFAULT_STATS_WINDOW),
})

const deleteQuerySchema = z.object({ source: sourceFilterSchema })

// Le CORS est ouvert pour la réception seulement : l'origine appelante est renvoyée telle
// quelle, parce que `sendBeacon` envoie ses requêtes avec les credentials.
const corsHeaders = (origin: string | undefined): Record<string, string> => {
  if (origin === undefined) return {}
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Credentials': 'true',
    Vary: 'Origin',
  }
}

const preflightHeaders = ({
  origin,
  requestedMethod,
  requestedHeaders,
}: {
  origin: string | undefined
  requestedMethod: string
  requestedHeaders: string | undefined
}): Record<string, string> => ({
  ...corsHeaders(origin),
  'Access-Control-Allow-Methods': requestedMethod,
  ...(requestedHeaders === undefined ? {} : { 'Access-Control-Allow-Headers': requestedHeaders }),
})

const readBody = async (
  context: Context,
): Promise<{ body: string | null; bodyTruncated: boolean }> => {
  const bytes = new Uint8Array(await context.req.arrayBuffer())
  if (bytes.byteLength === 0) return { body: null, bodyTruncated: false }

  const text = new TextDecoder().decode(bytes.subarray(0, MAX_BODY_BYTES))
  // Postgres refuse l'octet nul dans un `text` : un corps binaire ferait échouer l'écriture.
  return { body: text.replaceAll('\u0000', ''), bodyTruncated: bytes.byteLength > MAX_BODY_BYTES }
}

const pathAfterSource = ({ pathname, source }: { pathname: string; source: string }): string => {
  const path = pathname.slice(`/in/${source}`.length)
  return path === '' ? '/' : path
}

/**
 * Enregistre une requête à la fois. Le dépôt cherche un envoi jumeau déjà enregistré pour
 * marquer un doublon : deux jumeaux arrivés ensemble et écrits en parallèle ne se verraient pas.
 */
const createInsertQueue = (
  repository: CapturedRequestRepository,
): ((request: NewCapturedRequest) => Promise<CapturedRequest>) => {
  let lastInsert: Promise<unknown> = Promise.resolve()

  return (request) => {
    const insert = lastInsert.then(() => repository.insert(request))
    // Une écriture en échec ne doit pas bloquer les suivantes.
    lastInsert = insert.catch(() => undefined)
    return insert
  }
}

export const createApp = ({
  repository,
  broadcaster,
}: {
  repository: CapturedRequestRepository
  broadcaster: Broadcaster
}): Hono => {
  const app = new Hono()
  const insertInOrder = createInsertQueue(repository)

  const capture = async (context: Context): Promise<Response> => {
    const source = context.req.param('source') ?? ''
    if (!SOURCE_PATTERN.test(source)) return context.json({ message: INVALID_SOURCE_MESSAGE }, 404)

    const origin = context.req.header('origin')
    const requestedMethod = context.req.header('access-control-request-method')
    const isPreflight = context.req.method === 'OPTIONS' && requestedMethod !== undefined
    if (isPreflight) {
      const requestedHeaders = context.req.header('access-control-request-headers')
      return context.body(
        null,
        204,
        preflightHeaders({ origin, requestedMethod, requestedHeaders }),
      )
    }

    const url = new URL(context.req.url)
    const { body, bodyTruncated } = await readBody(context)

    const request = {
      source,
      method: context.req.method,
      path: pathAfterSource({ pathname: url.pathname, source }),
      queryString: url.search.slice(1),
      headers: redactHeaders(context.req.header()),
      body,
      bodyTruncated,
    }

    try {
      const stored = await insertInOrder({ ...request, index: buildRequestIndex(request) })
      broadcaster.publish(toView(stored))
    } catch (error) {
      // Un catcher qui avale ses pannes ferait croire que rien n'est parti.
      console.error('[http-catcher] écriture impossible', error)
      return context.json({ message: CAPTURE_FAILED_MESSAGE }, 500)
    }

    return context.body(null, 204, corsHeaders(origin))
  }

  app.all('/in/:source', capture)
  app.all('/in/:source/*', capture)

  // Aucun en-tête CORS sous /api : un autre site ouvert dans le navigateur ne doit pouvoir
  // ni lire ni vider les captures.
  app.get('/api/requests', async (context) => {
    const query = listQuerySchema.safeParse(context.req.query())
    if (!query.success) return context.json({ message: INVALID_QUERY_MESSAGE }, 400)

    const requests = await repository.list({
      source: query.data.source,
      category: query.data.category,
      action: query.data.action,
      from: query.data.from,
      to: query.data.to,
      limit: query.data.limit,
    })
    return context.json(requests.map(toView))
  })

  app.get('/api/stats', async (context) => {
    const query = statsQuerySchema.safeParse(context.req.query())
    if (!query.success) return context.json({ message: INVALID_QUERY_MESSAGE }, 400)

    const { source, window: timeWindow } = query.data
    const now = new Date()
    const { rows, truncated } = await repository.listStatRows({
      source,
      since: windowStart({ timeWindow, now }).toISOString(),
    })
    return context.json(buildStats({ rows, timeWindow, now, truncated }))
  })

  app.delete('/api/requests', async (context) => {
    const query = deleteQuerySchema.safeParse(context.req.query())
    if (!query.success) return context.json({ message: INVALID_QUERY_MESSAGE }, 400)

    await repository.deleteAll({ source: query.data.source })
    return context.body(null, 204)
  })

  app.get('/api/sources', async (context) => context.json(await repository.listSources()))

  app.get('/api/requests/stream', (context) =>
    streamSSE(context, async (stream) => {
      // L'abonnement passe avant tout `await` : aucune requête ne doit se glisser entre
      // l'ouverture du flux et l'abonnement.
      const unsubscribe = broadcaster.subscribe((view) => {
        void stream.writeSSE({ event: 'request', data: JSON.stringify(view) })
      })
      const ping = setInterval(() => {
        void stream.writeSSE({ event: 'ping', data: '' })
      }, STREAM_PING_MS)

      await new Promise<void>((resolve) => {
        stream.onAbort(() => {
          unsubscribe()
          clearInterval(ping)
          resolve()
        })
      })
    }),
  )

  app.onError((error, context) => {
    console.error('[http-catcher] erreur', error)
    const isApiPath = context.req.path.startsWith('/api/')
    const message = isApiPath ? DATABASE_DOWN_MESSAGE : UNEXPECTED_ERROR_MESSAGE
    return context.json({ message }, 500)
  })

  return app
}
