import { type Context, Hono } from 'hono'

import type { Broadcaster } from '@/server/broadcaster'
import { redactHeaders } from '@/server/redactHeaders'
import type { CapturedRequestRepository } from '@/server/repository'
import { toView } from '@/shared/decodeRequest'
import { MAX_BODY_BYTES, SOURCE_PATTERN } from '@/shared/limits'

const INVALID_SOURCE_MESSAGE = 'Source invalide.'
const CAPTURE_FAILED_MESSAGE = "La requête n'a pas pu être enregistrée."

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

export const createApp = ({
  repository,
  broadcaster,
}: {
  repository: CapturedRequestRepository
  broadcaster: Broadcaster
}): Hono => {
  const app = new Hono()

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

    try {
      const stored = await repository.insert({
        source,
        method: context.req.method,
        path: pathAfterSource({ pathname: url.pathname, source }),
        queryString: url.search.slice(1),
        headers: redactHeaders(context.req.header()),
        body,
        bodyTruncated,
      })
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

  return app
}
