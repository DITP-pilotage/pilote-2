import { appendLiveRequest, mergeRequests, removeLiveRequests } from '@/client/lib/liveRequests'
import type { CapturedRequestView } from '@/shared/capturedRequest'
import { MAX_LIVE_ROWS } from '@/shared/limits'

const buildView = ({
  id,
  source = 'ppg',
}: {
  id: string
  source?: string
}): CapturedRequestView => ({
  id,
  receivedAt: '2026-12-17T13:00:00.000Z',
  source,
  method: 'POST',
  path: '/matomo.php',
  queryString: '',
  headers: {},
  body: null,
  bodyTruncated: false,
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

    expect(idsOf(mergeRequests({ history, live, source: undefined }))).toEqual(['3', '2', '1'])
  })

  it("garde les requêtes reçues en direct tant que l'historique n'est pas chargé", () => {
    const live = [buildView({ id: '3' })]

    expect(idsOf(mergeRequests({ history: undefined, live, source: undefined }))).toEqual(['3'])
  })

  it("ne double pas une requête présente dans l'historique et dans le direct", () => {
    const history = [buildView({ id: '3' }), buildView({ id: '2' })]
    const live = [buildView({ id: '3' })]

    expect(idsOf(mergeRequests({ history, live, source: undefined }))).toEqual(['3', '2'])
  })

  it("écarte les requêtes en direct d'une autre source que le filtre", () => {
    const history = [buildView({ id: '1' })]
    const live = [buildView({ id: '3' }), buildView({ id: '2', source: 'kpilote' })]

    expect(idsOf(mergeRequests({ history, live, source: 'ppg' }))).toEqual(['3', '1'])
  })

  it('range les requêtes de la plus récente à la plus ancienne, 10 avant 9', () => {
    const history = [buildView({ id: '9' }), buildView({ id: '8' })]
    const live = [buildView({ id: '10' })]

    expect(idsOf(mergeRequests({ history, live, source: undefined }))).toEqual(['10', '9', '8'])
  })

  it('ne garde que les 500 lignes les plus récentes', () => {
    const history = Array.from({ length: MAX_LIVE_ROWS }, (_unused, index) =>
      buildView({ id: String(MAX_LIVE_ROWS - index) }),
    )
    const live = [buildView({ id: String(MAX_LIVE_ROWS + 1) })]

    const merged = mergeRequests({ history, live, source: undefined })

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
