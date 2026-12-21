import type { RequestIndex } from '@/server/requestIndex'
import type { CapturedRequest } from '@/shared/capturedRequest'
import { DUPLICATE_WINDOW_MS, MAX_STAT_ROWS } from '@/shared/limits'
import type { StatRow } from '@/shared/stats'

export type NewCapturedRequest = Omit<CapturedRequest, 'id' | 'receivedAt' | 'duplicateOf'> & {
  index: RequestIndex
}

export type ListFilter = {
  source: string | undefined
  /** Catégorie et action d'un événement Matomo. */
  category: string | undefined
  action: string | undefined
  /** Intervalle de réception, en ISO : début compris, fin exclue. */
  from: string | undefined
  to: string | undefined
  limit: number
}

export type CapturedRequestRepository = {
  /** Marque la requête doublon d'un envoi de même empreinte reçu dans la seconde. */
  insert: (request: NewCapturedRequest) => Promise<CapturedRequest>
  /** Les plus récentes d'abord. */
  list: (filter: ListFilter) => Promise<CapturedRequest[]>
  /** Index des requêtes reçues depuis `since`, les plus récentes d'abord, plafonné. */
  listStatRows: (filter: {
    source: string | undefined
    since: string
  }) => Promise<{ rows: StatRow[]; truncated: boolean }>
  /** Triées par ordre alphabétique. */
  listSources: () => Promise<string[]>
  deleteAll: (filter: { source: string | undefined }) => Promise<void>
}

type StoredRow = { request: CapturedRequest; index: RequestIndex }

const matchesFilter = ({ row, filter }: { row: StoredRow; filter: ListFilter }): boolean => {
  const { request, index } = row
  if (filter.source !== undefined && request.source !== filter.source) return false
  if (filter.category !== undefined && index.category !== filter.category) return false
  if (filter.action !== undefined && index.action !== filter.action) return false
  if (filter.from !== undefined && request.receivedAt < filter.from) return false
  if (filter.to !== undefined && request.receivedAt >= filter.to) return false
  return true
}

const toStatRow = ({ request, index }: StoredRow): StatRow => ({
  receivedAt: request.receivedAt,
  source: request.source,
  kind: index.kind,
  category: index.category,
  action: index.action,
  isDuplicate: request.duplicateOf !== null,
})

export const createInMemoryRepository = ({
  now = () => new Date(),
}: { now?: () => Date } = {}): CapturedRequestRepository => {
  // Les plus récentes d'abord.
  let rows: StoredRow[] = []
  let lastId = 0

  return {
    insert: ({ index, ...request }) => {
      lastId += 1
      const receivedAt = now()
      const twin = rows.find(
        (row) =>
          row.index.fingerprint === index.fingerprint &&
          receivedAt.getTime() - new Date(row.request.receivedAt).getTime() <= DUPLICATE_WINDOW_MS,
      )
      const stored = {
        ...request,
        id: String(lastId),
        receivedAt: receivedAt.toISOString(),
        duplicateOf: twin?.request.id ?? null,
      }
      rows = [{ request: stored, index }, ...rows]
      return Promise.resolve(stored)
    },
    list: (filter) =>
      Promise.resolve(
        rows
          .filter((row) => matchesFilter({ row, filter }))
          .slice(0, filter.limit)
          .map((row) => row.request),
      ),
    listStatRows: ({ source, since }) => {
      const matching = rows.filter((row) => {
        if (source !== undefined && row.request.source !== source) return false
        return row.request.receivedAt >= since
      })
      return Promise.resolve({
        rows: matching.slice(0, MAX_STAT_ROWS).map(toStatRow),
        truncated: matching.length > MAX_STAT_ROWS,
      })
    },
    listSources: () =>
      Promise.resolve([...new Set(rows.map((row) => row.request.source))].toSorted()),
    deleteAll: ({ source }) => {
      rows = source === undefined ? [] : rows.filter((row) => row.request.source !== source)
      return Promise.resolve()
    },
  }
}
