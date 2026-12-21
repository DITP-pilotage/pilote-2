import { countBy } from 'es-toolkit'
import { z } from 'zod'

import { TOP_ACTIONS_LIMIT } from '@/shared/limits'

export const REQUEST_KINDS = ['matomo-event', 'matomo-page-view', 'raw'] as const
export type RequestKind = (typeof REQUEST_KINDS)[number]

export const STATS_WINDOWS = ['5m', '30m', '1h', '24h'] as const
export type StatsWindow = (typeof STATS_WINDOWS)[number]
export const DEFAULT_STATS_WINDOW: StatsWindow = '5m'

// Soixante tranches environ par fenêtre : assez fin pour voir un clic, assez large pour lire.
export const WINDOW_SPEC: Record<StatsWindow, { durationSeconds: number; bucketSeconds: number }> =
  {
    '5m': { durationSeconds: 300, bucketSeconds: 5 },
    '30m': { durationSeconds: 1800, bucketSeconds: 30 },
    '1h': { durationSeconds: 3600, bucketSeconds: 60 },
    '24h': { durationSeconds: 86_400, bucketSeconds: 900 },
  }

const LAST_MINUTE_MS = 60_000

/** Ce que les chiffres lisent d'une requête : son index, sans ses paramètres ni son corps. */
export type StatRow = {
  receivedAt: string
  source: string
  kind: RequestKind
  category: string | null
  action: string | null
  isDuplicate: boolean
}

const bucketSchema = z.object({
  start: z.string(),
  events: z.number().int(),
  pageViews: z.number().int(),
  others: z.number().int(),
  duplicates: z.number().int(),
})
export type StatsBucket = z.infer<typeof bucketSchema>

export const statsSchema = z.object({
  window: z.enum(STATS_WINDOWS),
  bucketSeconds: z.number().int(),
  from: z.string(),
  to: z.string(),
  totals: z.object({
    requests: z.number().int(),
    events: z.number().int(),
    pageViews: z.number().int(),
    others: z.number().int(),
    duplicates: z.number().int(),
  }),
  lastMinute: z.number().int(),
  buckets: z.array(bucketSchema),
  topActions: z.array(
    z.object({ category: z.string(), action: z.string(), count: z.number().int() }),
  ),
  sources: z.array(z.object({ source: z.string(), count: z.number().int() })),
  /** Vrai quand la fenêtre dépasse le plafond de lecture : les chiffres sont alors partiels. */
  truncated: z.boolean(),
})
export type Stats = z.infer<typeof statsSchema>

const BUCKET_FIELD_BY_KIND = {
  'matomo-event': 'events',
  'matomo-page-view': 'pageViews',
  raw: 'others',
} as const satisfies Record<RequestKind, keyof StatsBucket>

/**
 * Début de la fenêtre, calé sur un multiple de la tranche : la tranche en cours est la dernière,
 * et une requête garde la même tranche d'une lecture à l'autre.
 */
export const windowStart = ({ timeWindow, now }: { timeWindow: StatsWindow; now: Date }): Date => {
  const { durationSeconds, bucketSeconds } = WINDOW_SPEC[timeWindow]
  const bucketMs = bucketSeconds * 1000
  const lastBucketStart = Math.floor(now.getTime() / bucketMs) * bucketMs
  return new Date(lastBucketStart - (durationSeconds / bucketSeconds - 1) * bucketMs)
}

const emptyBuckets = ({
  timeWindow,
  from,
}: {
  timeWindow: StatsWindow
  from: Date
}): StatsBucket[] => {
  const { durationSeconds, bucketSeconds } = WINDOW_SPEC[timeWindow]
  return Array.from({ length: durationSeconds / bucketSeconds }, (_unused, index) => ({
    start: new Date(from.getTime() + index * bucketSeconds * 1000).toISOString(),
    events: 0,
    pageViews: 0,
    others: 0,
    duplicates: 0,
  }))
}

const ACTION_KEY_SEPARATOR = '\u0000'

const rankActions = (rows: StatRow[]): Stats['topActions'] => {
  const events = rows.flatMap((row) =>
    row.category === null || row.action === null
      ? []
      : [{ category: row.category, action: row.action }],
  )
  const countByKey = countBy(
    events,
    (event) => `${event.category}${ACTION_KEY_SEPARATOR}${event.action}`,
  )

  return Object.entries(countByKey)
    .map(([key, count]) => {
      const [category = '', action = ''] = key.split(ACTION_KEY_SEPARATOR)
      return { category, action, count }
    })
    .toSorted(
      (left, right) =>
        right.count - left.count ||
        left.category.localeCompare(right.category) ||
        left.action.localeCompare(right.action),
    )
    .slice(0, TOP_ACTIONS_LIMIT)
}

const rankSources = (rows: StatRow[]): Stats['sources'] =>
  Object.entries(countBy(rows, (row) => row.source))
    .map(([source, count]) => ({ source, count }))
    .toSorted((left, right) => right.count - left.count || left.source.localeCompare(right.source))

const sumOf = ({
  buckets,
  field,
}: {
  buckets: StatsBucket[]
  field: Exclude<keyof StatsBucket, 'start'>
}): number => buckets.reduce((total, bucket) => total + bucket[field], 0)

export const buildStats = ({
  rows,
  timeWindow,
  now,
  truncated,
}: {
  rows: StatRow[]
  timeWindow: StatsWindow
  now: Date
  truncated: boolean
}): Stats => {
  const { bucketSeconds } = WINDOW_SPEC[timeWindow]
  const from = windowStart({ timeWindow, now })
  const buckets = emptyBuckets({ timeWindow, from })
  const inWindow = rows.filter((row) => new Date(row.receivedAt).getTime() >= from.getTime())

  for (const row of inWindow) {
    const elapsedMs = new Date(row.receivedAt).getTime() - from.getTime()
    const bucket = buckets[Math.floor(elapsedMs / (bucketSeconds * 1000))]
    // Une requête datée après `now` (horloge de la base en avance) n'a pas de tranche.
    if (bucket === undefined) continue
    bucket[BUCKET_FIELD_BY_KIND[row.kind]] += 1
    if (row.isDuplicate) bucket.duplicates += 1
  }

  const events = sumOf({ buckets, field: 'events' })
  const pageViews = sumOf({ buckets, field: 'pageViews' })
  const others = sumOf({ buckets, field: 'others' })
  const lastMinuteStart = now.getTime() - LAST_MINUTE_MS

  return {
    window: timeWindow,
    bucketSeconds,
    from: from.toISOString(),
    to: now.toISOString(),
    totals: {
      requests: events + pageViews + others,
      events,
      pageViews,
      others,
      duplicates: sumOf({ buckets, field: 'duplicates' }),
    },
    lastMinute: inWindow.filter((row) => new Date(row.receivedAt).getTime() > lastMinuteStart)
      .length,
    buckets,
    topActions: rankActions(inWindow),
    sources: rankSources(inWindow),
    truncated,
  }
}
