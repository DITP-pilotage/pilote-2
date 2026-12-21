import { matchesFilters, type RequestFilters } from '@/client/lib/requestFilters'
import type { CapturedRequestView } from '@/shared/capturedRequest'

const NO_FILTER: RequestFilters = { source: undefined, action: null, range: null }

const buildView = (overrides: Partial<CapturedRequestView> = {}): CapturedRequestView => ({
  id: '1',
  receivedAt: '2026-12-21T12:00:06.000Z',
  source: 'ppg',
  method: 'POST',
  path: '/matomo.php',
  queryString: '',
  headers: {},
  body: null,
  bodyTruncated: false,
  duplicateOf: null,
  decoded: {
    kind: 'matomo-event',
    siteId: '1',
    category: 'assistant_ia',
    action: 'ouvrir',
    name: null,
    value: null,
    url: null,
    pageTitle: null,
    dimensions: [],
    context: [],
  },
  ...overrides,
})

describe('matchesFilters', () => {
  it('garde tout sans filtre', () => {
    expect(matchesFilters({ view: buildView(), filters: NO_FILTER })).toBe(true)
  })

  it("écarte une requête d'une autre source", () => {
    const filters = { ...NO_FILTER, source: 'kpilote' }

    expect(matchesFilters({ view: buildView(), filters })).toBe(false)
  })

  it("garde l'événement de la catégorie et de l'action filtrées", () => {
    const filters = { ...NO_FILTER, action: { category: 'assistant_ia', action: 'ouvrir' } }

    expect(matchesFilters({ view: buildView(), filters })).toBe(true)
  })

  it("écarte un événement d'une autre action", () => {
    const filters = { ...NO_FILTER, action: { category: 'assistant_ia', action: 'fermer' } }

    expect(matchesFilters({ view: buildView(), filters })).toBe(false)
  })

  it("écarte une requête qui n'est pas un événement quand une action est filtrée", () => {
    const filters = { ...NO_FILTER, action: { category: 'assistant_ia', action: 'ouvrir' } }

    expect(matchesFilters({ view: buildView({ decoded: { kind: 'raw' } }), filters })).toBe(false)
  })

  it("garde une requête reçue dans l'intervalle, début compris et fin exclue", () => {
    const range = { from: '2026-12-21T12:00:05.000Z', to: '2026-12-21T12:00:10.000Z' }
    const isKept = (receivedAt: string): boolean =>
      matchesFilters({ view: buildView({ receivedAt }), filters: { ...NO_FILTER, range } })

    expect(isKept('2026-12-21T12:00:05.000Z')).toBe(true)
    expect(isKept('2026-12-21T12:00:09.999Z')).toBe(true)
    expect(isKept('2026-12-21T12:00:10.000Z')).toBe(false)
    expect(isKept('2026-12-21T12:00:04.999Z')).toBe(false)
  })
})
