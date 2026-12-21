import { z } from 'zod'

export const capturedRequestSchema = z.object({
  // Identité Postgres (bigint) : gardée en chaîne, elle ne sert qu'à ordonner et dédoublonner.
  id: z.string(),
  receivedAt: z.string(),
  source: z.string(),
  method: z.string(),
  path: z.string(),
  queryString: z.string(),
  headers: z.record(z.string(), z.string()),
  body: z.string().nullable(),
  bodyTruncated: z.boolean(),
  /** Identifiant de l'envoi identique reçu juste avant, quand celui-ci en est le doublon. */
  duplicateOf: z.string().nullable(),
})
export type CapturedRequest = z.infer<typeof capturedRequestSchema>

export const matomoDimensionSchema = z.object({ slot: z.number().int(), value: z.string() })
export type MatomoDimension = z.infer<typeof matomoDimensionSchema>

export const contextEntrySchema = z.object({ key: z.string(), value: z.string() })
export type ContextEntry = z.infer<typeof contextEntrySchema>

export const decodedRequestSchema = z.discriminatedUnion('kind', [
  z.object({
    kind: z.literal('matomo-event'),
    siteId: z.string().nullable(),
    category: z.string(),
    action: z.string(),
    name: z.string().nullable(),
    value: z.string().nullable(),
    url: z.string().nullable(),
    pageTitle: z.string().nullable(),
    dimensions: z.array(matomoDimensionSchema),
    context: z.array(contextEntrySchema),
  }),
  z.object({
    kind: z.literal('matomo-page-view'),
    siteId: z.string().nullable(),
    url: z.string().nullable(),
    pageTitle: z.string().nullable(),
    dimensions: z.array(matomoDimensionSchema),
    context: z.array(contextEntrySchema),
  }),
  z.object({ kind: z.literal('raw') }),
])
export type DecodedRequest = z.infer<typeof decodedRequestSchema>

export const capturedRequestViewSchema = capturedRequestSchema.extend({
  decoded: decodedRequestSchema,
})
export type CapturedRequestView = z.infer<typeof capturedRequestViewSchema>

export const capturedRequestViewListSchema = z.array(capturedRequestViewSchema)

export const sourceListSchema = z.array(z.string())

export const errorResponseSchema = z.object({ message: z.string() })
