import type { RequestFilters } from '@/client/lib/requestFilters'
import {
  type CapturedRequestView,
  capturedRequestViewListSchema,
  errorResponseSchema,
  sourceListSchema,
} from '@/shared/capturedRequest'
import { type Stats, statsSchema, type StatsWindow } from '@/shared/stats'

const readErrorMessage = async (response: Response): Promise<string> => {
  const payload: unknown = await response.json().catch(() => null)
  return errorResponseSchema.safeParse(payload).data?.message ?? `Erreur ${response.status}`
}

const ensureOk = async (response: Response): Promise<Response> => {
  if (response.ok) return response
  throw new Error(await readErrorMessage(response))
}

// Les valeurs absentes sont omises : un paramètre vide ferait échouer la validation du serveur.
const withQuery = ({
  path,
  params,
}: {
  path: string
  params: Record<string, string | undefined>
}): string => {
  const query = new URLSearchParams(
    Object.entries(params).flatMap(([key, value]) => (value === undefined ? [] : [[key, value]])),
  ).toString()
  return query === '' ? path : `${path}?${query}`
}

export const fetchRequests = async ({
  source,
  action,
  range,
}: RequestFilters): Promise<CapturedRequestView[]> => {
  const params = {
    source,
    category: action?.category,
    action: action?.action,
    from: range?.from,
    to: range?.to,
  }
  const response = await ensureOk(await fetch(withQuery({ path: '/api/requests', params })))
  return capturedRequestViewListSchema.parse(await response.json())
}

export const fetchStats = async ({
  source,
  timeWindow,
}: {
  source: string | undefined
  timeWindow: StatsWindow
}): Promise<Stats> => {
  const response = await ensureOk(
    await fetch(withQuery({ path: '/api/stats', params: { source, window: timeWindow } })),
  )
  return statsSchema.parse(await response.json())
}

export const fetchSources = async (): Promise<string[]> => {
  const response = await ensureOk(await fetch('/api/sources'))
  return sourceListSchema.parse(await response.json())
}

export const deleteRequests = async ({ source }: { source: string | undefined }): Promise<void> => {
  await ensureOk(
    await fetch(withQuery({ path: '/api/requests', params: { source } }), { method: 'DELETE' }),
  )
}
