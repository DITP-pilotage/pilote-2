import { mergeLiveRequest } from '@/client/lib/liveRequests'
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

describe('mergeLiveRequest', () => {
  it('ajoute la requête reçue en tête', () => {
    const current = [buildView({ id: '2' }), buildView({ id: '1' })]

    const merged = mergeLiveRequest({
      current,
      incoming: buildView({ id: '3' }),
      source: undefined,
    })

    expect(idsOf(merged)).toEqual(['3', '2', '1'])
  })

  it('ignore une requête déjà présente', () => {
    const current = [buildView({ id: '2' }), buildView({ id: '1' })]

    const merged = mergeLiveRequest({
      current,
      incoming: buildView({ id: '2' }),
      source: undefined,
    })

    expect(merged).toBe(current)
  })

  it("ignore une requête d'une autre source que le filtre", () => {
    const current = [buildView({ id: '1' })]

    const merged = mergeLiveRequest({
      current,
      incoming: buildView({ id: '2', source: 'kpilote' }),
      source: 'ppg',
    })

    expect(merged).toBe(current)
  })

  it('ajoute une requête de la source filtrée', () => {
    const current = [buildView({ id: '1' })]

    const merged = mergeLiveRequest({ current, incoming: buildView({ id: '2' }), source: 'ppg' })

    expect(idsOf(merged)).toEqual(['2', '1'])
  })

  it('garde toutes les sources sans filtre', () => {
    const current = [buildView({ id: '1' })]

    const merged = mergeLiveRequest({
      current,
      incoming: buildView({ id: '2', source: 'kpilote' }),
      source: undefined,
    })

    expect(idsOf(merged)).toEqual(['2', '1'])
  })

  it('ne garde que les 500 lignes les plus récentes', () => {
    const current = Array.from({ length: MAX_LIVE_ROWS }, (_unused, index) =>
      buildView({ id: String(MAX_LIVE_ROWS - index) }),
    )

    const merged = mergeLiveRequest({
      current,
      incoming: buildView({ id: String(MAX_LIVE_ROWS + 1) }),
      source: undefined,
    })

    expect(merged).toHaveLength(MAX_LIVE_ROWS)
    expect(merged[0]?.id).toBe(String(MAX_LIVE_ROWS + 1))
    expect(merged.at(-1)?.id).toBe('2')
  })
})
