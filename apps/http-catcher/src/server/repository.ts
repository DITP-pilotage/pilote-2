import type { CapturedRequest } from '@/shared/capturedRequest'

export type NewCapturedRequest = Omit<CapturedRequest, 'id' | 'receivedAt'>

export type CapturedRequestRepository = {
  insert: (request: NewCapturedRequest) => Promise<CapturedRequest>
  /** Les plus récentes d'abord. */
  list: (filter: { source: string | undefined; limit: number }) => Promise<CapturedRequest[]>
  /** Triées par ordre alphabétique. */
  listSources: () => Promise<string[]>
  deleteAll: (filter: { source: string | undefined }) => Promise<void>
}

export const createInMemoryRepository = (): CapturedRequestRepository => {
  let rows: CapturedRequest[] = []
  let lastId = 0

  return {
    insert: (request) => {
      lastId += 1
      const stored = { ...request, id: String(lastId), receivedAt: new Date().toISOString() }
      rows = [stored, ...rows]
      return Promise.resolve(stored)
    },
    list: ({ source, limit }) => {
      const matching = source === undefined ? rows : rows.filter((row) => row.source === source)
      return Promise.resolve(matching.slice(0, limit))
    },
    listSources: () => Promise.resolve([...new Set(rows.map((row) => row.source))].toSorted()),
    deleteAll: ({ source }) => {
      rows = source === undefined ? [] : rows.filter((row) => row.source !== source)
      return Promise.resolve()
    },
  }
}
