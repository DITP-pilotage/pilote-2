import type {
  CapturedRequest,
  CapturedRequestView,
  ContextEntry,
  DecodedRequest,
  MatomoDimension,
} from '@/shared/capturedRequest'

type DecodableRequest = Pick<CapturedRequest, 'path' | 'queryString' | 'headers' | 'body'>

const MATOMO_PATHS = ['/matomo.php', '/piwik.php']
const FORM_CONTENT_TYPE = 'application/x-www-form-urlencoded'
const DIMENSION_PARAM = /^dimension(\d+)$/

const hasFormBody = (request: DecodableRequest): boolean => {
  const contentType = request.headers['content-type'] ?? ''
  return contentType.toLowerCase().startsWith(FORM_CONTENT_TYPE)
}

// Nos émetteurs mettent tout dans la query string, le tracker officiel de Matomo dans le corps.
const readParams = (request: DecodableRequest): URLSearchParams => {
  const params = new URLSearchParams(request.queryString)
  if (request.body === null) return params
  if (!hasFormBody(request)) return params

  for (const [key, value] of new URLSearchParams(request.body)) {
    if (!params.has(key)) params.set(key, value)
  }
  return params
}

const readDimensions = (params: URLSearchParams): MatomoDimension[] =>
  [...params]
    .flatMap(([key, value]) => {
      const slot = DIMENSION_PARAM.exec(key)?.[1]
      return slot === undefined ? [] : [{ slot: Number(slot), value }]
    })
    .toSorted((left, right) => left.slot - right.slot)

const toContextEntry = (pair: string): ContextEntry[] => {
  const separatorIndex = pair.indexOf('=')
  if (separatorIndex <= 0) return []
  return [{ key: pair.slice(0, separatorIndex), value: pair.slice(separatorIndex + 1) }]
}

// Les émetteurs replient les clés sans dimension en suffixe du nom : `nom?cle=valeur&cle2=valeur2`.
// Le suffixe n'est pas ré-encodé : `URLSearchParams` y changerait un « + » en espace.
const splitEventName = (
  rawName: string | null,
): { name: string | null; context: ContextEntry[] } => {
  if (rawName === null) return { name: null, context: [] }

  const separatorIndex = rawName.indexOf('?')
  if (separatorIndex === -1) return { name: rawName, context: [] }

  const context = rawName
    .slice(separatorIndex + 1)
    .split('&')
    .flatMap(toContextEntry)
  if (context.length === 0) return { name: rawName, context: [] }

  return { name: rawName.slice(0, separatorIndex), context }
}

const readUrlContext = (url: string | null): ContextEntry[] => {
  if (url === null) return []
  if (!URL.canParse(url)) return []
  return [...new URL(url).searchParams].map(([key, value]) => ({ key, value }))
}

const isMatomoRequest = (request: DecodableRequest, params: URLSearchParams): boolean => {
  const hasMatomoPath = MATOMO_PATHS.some((matomoPath) => request.path.endsWith(matomoPath))
  return hasMatomoPath && params.get('rec') === '1'
}

export const decodeRequest = (request: DecodableRequest): DecodedRequest => {
  const params = readParams(request)
  if (!isMatomoRequest(request, params)) return { kind: 'raw' }

  const siteId = params.get('idsite')
  const url = params.get('url')
  const pageTitle = params.get('action_name')
  const dimensions = readDimensions(params)
  const category = params.get('e_c')
  const action = params.get('e_a')

  if (category === null || action === null) {
    return {
      kind: 'matomo-page-view',
      siteId,
      url,
      pageTitle,
      dimensions,
      context: readUrlContext(url),
    }
  }

  const { name, context } = splitEventName(params.get('e_n'))
  return {
    kind: 'matomo-event',
    siteId,
    category,
    action,
    name,
    value: params.get('e_v'),
    url,
    pageTitle,
    dimensions,
    context,
  }
}

export const toView = (request: CapturedRequest): CapturedRequestView => ({
  ...request,
  decoded: decodeRequest(request),
})
