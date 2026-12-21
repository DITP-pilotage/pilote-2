import { describeRequest } from '@/client/lib/describeRequest'
import type { CapturedRequestView, DecodedRequest } from '@/shared/capturedRequest'

const buildView = ({
  decoded,
  method = 'POST',
  path = '/matomo.php',
}: {
  decoded: DecodedRequest
  method?: string
  path?: string
}): CapturedRequestView => ({
  id: '1',
  receivedAt: '2026-12-17T13:00:00.000Z',
  source: 'ppg',
  method,
  path,
  queryString: '',
  headers: {},
  body: null,
  bodyTruncated: false,
  duplicateOf: null,
  decoded,
})

const buildEvent = (
  overrides: Partial<Extract<DecodedRequest, { kind: 'matomo-event' }>> = {},
): DecodedRequest => ({
  kind: 'matomo-event',
  siteId: '103',
  category: 'assistant_ia',
  action: 'ouvrir',
  name: 'bouton_flottant',
  value: null,
  url: null,
  pageTitle: null,
  dimensions: [],
  context: [],
  ...overrides,
})

const buildPageView = (
  overrides: Partial<Extract<DecodedRequest, { kind: 'matomo-page-view' }>> = {},
): DecodedRequest => ({
  kind: 'matomo-page-view',
  siteId: '7',
  url: 'https://kpilote.modernisation.localhost/indicateurs?app_area=webapp',
  pageTitle: 'Accueil',
  dimensions: [],
  context: [{ key: 'app_area', value: 'webapp' }],
  ...overrides,
})

describe('describeRequest', () => {
  it('résume un événement Matomo', () => {
    const view = buildView({
      decoded: buildEvent({
        dimensions: [
          { slot: 1, value: 'dev' },
          { slot: 4, value: 'DITP' },
        ],
      }),
    })

    expect(describeRequest(view)).toEqual({
      label: 'Matomo · événement',
      summary: 'assistant_ia / ouvrir / bouton_flottant',
      tags: ['dim 1=dev', 'dim 4=DITP'],
    })
  })

  it('résume un événement sans nom', () => {
    const view = buildView({
      decoded: buildEvent({ category: 'navigation', action: 'clic', name: null }),
    })

    expect(describeRequest(view)).toEqual({
      label: 'Matomo · événement',
      summary: 'navigation / clic',
      tags: [],
    })
  })

  it('ajoute le contexte replié aux étiquettes, après les dimensions', () => {
    const view = buildView({
      decoded: buildEvent({
        dimensions: [{ slot: 1, value: 'dev' }],
        context: [
          { key: 'entity_id', value: 'IND-506' },
          { key: 'source', value: 'dashboard' },
        ],
      }),
    })

    expect(describeRequest(view).tags).toEqual([
      'dim 1=dev',
      'entity_id=IND-506',
      'source=dashboard',
    ])
  })

  it('résume une page vue par son titre et son chemin', () => {
    expect(describeRequest(buildView({ decoded: buildPageView() }))).toEqual({
      label: 'Matomo · page vue',
      summary: '« Accueil » /indicateurs',
      tags: ['app_area=webapp'],
    })
  })

  it('résume une page vue sans titre par son chemin', () => {
    const view = buildView({ decoded: buildPageView({ pageTitle: null }) })

    expect(describeRequest(view).summary).toBe('/indicateurs')
  })

  it('résume une page vue sans titre ni URL par un tiret', () => {
    const view = buildView({ decoded: buildPageView({ pageTitle: null, url: null, context: [] }) })

    expect(describeRequest(view)).toEqual({ label: 'Matomo · page vue', summary: '-', tags: [] })
  })

  it('résume une requête brute par sa méthode et son chemin', () => {
    const view = buildView({ decoded: { kind: 'raw' }, method: 'POST', path: '/v3/smtp/email' })

    expect(describeRequest(view)).toEqual({ label: 'POST', summary: '/v3/smtp/email', tags: [] })
  })
})
