import {
  appendLiveRequest,
  mergeRequests,
  removeLiveRequests,
  splitAtPause,
} from '@/client/lib/liveRequests'
import type { RequestFilters } from '@/client/lib/requestFilters'
import type { CapturedRequestView } from '@/shared/capturedRequest'
import { MAX_LIVE_ROWS } from '@/shared/limits'

const NO_FILTER: RequestFilters = { source: undefined, action: null, range: null }

const buildView = ({
  id,
  source = 'ppg',
  receivedAt = '2026-12-17T13:00:00.000Z',
}: {
  id: string
  source?: string
  receivedAt?: string
}): CapturedRequestView => ({
  id,
  receivedAt,
  source,
  method: 'POST',
  path: '/matomo.php',
  queryString: '',
  headers: {},
  body: null,
  bodyTruncated: false,
  duplicateOf: null,
  decoded: { kind: 'raw' },
})

const idsOf = (views: CapturedRequestView[]): string[] => views.map((view) => view.id)

describe('appendLiveRequest', () => {
  it('ajoute la requête reçue en tête', () => {
    const live = [buildView({ id: '2' }), buildView({ id: '1' })]

    expect(idsOf(appendLiveRequest({ live, incoming: buildView({ id: '3' }) }))).toEqual([
      '3',
      '2',
      '1',
    ])
  })

  it('ignore une requête déjà reçue', () => {
    const live = [buildView({ id: '2' }), buildView({ id: '1' })]

    expect(appendLiveRequest({ live, incoming: buildView({ id: '2' }) })).toBe(live)
  })

  it('ne garde que les 500 requêtes les plus récentes', () => {
    const live = Array.from({ length: MAX_LIVE_ROWS }, (_unused, index) =>
      buildView({ id: String(MAX_LIVE_ROWS - index) }),
    )

    const appended = appendLiveRequest({
      live,
      incoming: buildView({ id: String(MAX_LIVE_ROWS + 1) }),
    })

    expect(appended).toHaveLength(MAX_LIVE_ROWS)
    expect(appended[0]?.id).toBe(String(MAX_LIVE_ROWS + 1))
    expect(appended.at(-1)?.id).toBe('2')
  })
})

describe('mergeRequests', () => {
  it("garde une requête reçue en direct que l'historique ne contient pas encore", () => {
    // L'historique vient d'une lecture antérieure à l'arrivée de la requête 3.
    const history = [buildView({ id: '2' }), buildView({ id: '1' })]
    const live = [buildView({ id: '3' })]

    expect(idsOf(mergeRequests({ history, live, filters: NO_FILTER }))).toEqual(['3', '2', '1'])
  })

  it("garde les requêtes reçues en direct tant que l'historique n'est pas chargé", () => {
    const live = [buildView({ id: '3' })]

    expect(idsOf(mergeRequests({ history: undefined, live, filters: NO_FILTER }))).toEqual(['3'])
  })

  it("ne double pas une requête présente dans l'historique et dans le direct", () => {
    const history = [buildView({ id: '3' }), buildView({ id: '2' })]
    const live = [buildView({ id: '3' })]

    expect(idsOf(mergeRequests({ history, live, filters: NO_FILTER }))).toEqual(['3', '2'])
  })

  it("écarte les requêtes en direct d'une autre source que le filtre", () => {
    const history = [buildView({ id: '1' })]
    const live = [buildView({ id: '3' }), buildView({ id: '2', source: 'kpilote' })]

    expect(
      idsOf(mergeRequests({ history, live, filters: { ...NO_FILTER, source: 'ppg' } })),
    ).toEqual(['3', '1'])
  })

  it('range les requêtes de la plus récente à la plus ancienne, 10 avant 9', () => {
    const history = [buildView({ id: '9' }), buildView({ id: '8' })]
    const live = [buildView({ id: '10' })]

    expect(idsOf(mergeRequests({ history, live, filters: NO_FILTER }))).toEqual(['10', '9', '8'])
  })

  it('ne garde que les 500 lignes les plus récentes', () => {
    const history = Array.from({ length: MAX_LIVE_ROWS }, (_unused, index) =>
      buildView({ id: String(MAX_LIVE_ROWS - index) }),
    )
    const live = [buildView({ id: String(MAX_LIVE_ROWS + 1) })]

    const merged = mergeRequests({ history, live, filters: NO_FILTER })

    expect(merged).toHaveLength(MAX_LIVE_ROWS)
    expect(merged[0]?.id).toBe(String(MAX_LIVE_ROWS + 1))
    expect(merged.at(-1)?.id).toBe('2')
  })
})

describe('removeLiveRequests', () => {
  it('retire les requêtes de la source vidée et garde les autres', () => {
    const live = [buildView({ id: '2', source: 'kpilote' }), buildView({ id: '1' })]

    expect(idsOf(removeLiveRequests({ live, source: 'ppg' }))).toEqual(['2'])
  })

  it('retire tout sans filtre', () => {
    const live = [buildView({ id: '2', source: 'kpilote' }), buildView({ id: '1' })]

    expect(removeLiveRequests({ live, source: undefined })).toEqual([])
  })
})

describe('splitAtPause', () => {
  const requests = [
    buildView({ id: '3', receivedAt: '2026-12-21T12:00:09.000Z' }),
    buildView({ id: '2', receivedAt: '2026-12-21T12:00:05.000Z' }),
    buildView({ id: '1', receivedAt: '2026-12-21T12:00:01.000Z' }),
  ]

  it('montre tout hors pause', () => {
    const { shown, pendingCount } = splitAtPause({ requests, pausedAt: null })

    expect(idsOf(shown)).toEqual(['3', '2', '1'])
    expect(pendingCount).toBe(0)
  })

  it('retient les requêtes reçues après la mise en pause et les compte', () => {
    const { shown, pendingCount } = splitAtPause({
      requests,
      pausedAt: '2026-12-21T12:00:05.000Z',
    })

    expect(idsOf(shown)).toEqual(['2', '1'])
    expect(pendingCount).toBe(1)
  })
})
