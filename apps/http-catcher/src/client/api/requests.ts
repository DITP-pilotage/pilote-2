import {
  type CapturedRequestView,
  capturedRequestViewListSchema,
  errorResponseSchema,
  sourceListSchema,
} from '@/shared/capturedRequest'

const readErrorMessage = async (response: Response): Promise<string> => {
  const payload: unknown = await response.json().catch(() => null)
  return errorResponseSchema.safeParse(payload).data?.message ?? `Erreur ${response.status}`
}

const ensureOk = async (response: Response): Promise<Response> => {
  if (response.ok) return response
  throw new Error(await readErrorMessage(response))
}

const withSource = ({ path, source }: { path: string; source: string | undefined }): string =>
  source === undefined ? path : `${path}?${new URLSearchParams({ source }).toString()}`

export const fetchRequests = async ({
  source,
}: {
  source: string | undefined
}): Promise<CapturedRequestView[]> => {
  const response = await ensureOk(await fetch(withSource({ path: '/api/requests', source })))
  return capturedRequestViewListSchema.parse(await response.json())
}

export const fetchSources = async (): Promise<string[]> => {
  const response = await ensureOk(await fetch('/api/sources'))
  return sourceListSchema.parse(await response.json())
}

export const deleteRequests = async ({ source }: { source: string | undefined }): Promise<void> => {
  await ensureOk(await fetch(withSource({ path: '/api/requests', source }), { method: 'DELETE' }))
}
