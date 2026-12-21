import type { CapturedRequest } from '@/shared/capturedRequest'
import { decodeRequest, toView } from '@/shared/decodeRequest'

type DecodableRequest = Pick<CapturedRequest, 'path' | 'queryString' | 'headers' | 'body'>

const buildRequest = (overrides: Partial<DecodableRequest> = {}): DecodableRequest => ({
  path: '/matomo.php',
  queryString: '',
  headers: {},
  body: null,
  ...overrides,
})

describe('decodeRequest', () => {
  it('décode un événement ppg avec ses dimensions', () => {
    const request = buildRequest({
      queryString:
        'idsite=103&rec=1&apiv=1&dimension4=DITP&dimension1=dev&e_c=assistant_ia&e_a=ouvrir&e_n=bouton_flottant&url=https%3A%2F%2Fpilote.modernisation.localhost%2Faccueil&rand=42',
    })

    expect(decodeRequest(request)).toEqual({
      kind: 'matomo-event',
      siteId: '103',
      category: 'assistant_ia',
      action: 'ouvrir',
      name: 'bouton_flottant',
      value: null,
      url: 'https://pilote.modernisation.localhost/accueil',
      pageTitle: null,
      dimensions: [
        { slot: 1, value: 'dev' },
        { slot: 4, value: 'DITP' },
      ],
      context: [],
    })
  })

  it("sépare le contexte replié dans le nom d'un événement", () => {
    const request = buildRequest({
      queryString:
        'rec=1&e_c=indicateur&e_a=open&e_n=indicateur.open%3Fentity_id%3DIND-506%26source%3Ddashboard',
    })

    expect(decodeRequest(request)).toEqual({
      kind: 'matomo-event',
      siteId: null,
      category: 'indicateur',
      action: 'open',
      name: 'indicateur.open',
      value: null,
      url: null,
      pageTitle: null,
      dimensions: [],
      context: [
        { key: 'entity_id', value: 'IND-506' },
        { key: 'source', value: 'dashboard' },
      ],
    })
  })

  it('garde un « + » du contexte replié', () => {
    const request = buildRequest({
      queryString: 'rec=1&e_c=recherche&e_a=lancer&e_n=recherche%3Fterme%3Da%2Bb',
    })

    expect(decodeRequest(request)).toMatchObject({
      name: 'recherche',
      context: [{ key: 'terme', value: 'a+b' }],
    })
  })

  it("garde entier un nom dont le « ? » n'est pas suivi de paires", () => {
    const request = buildRequest({ queryString: 'rec=1&e_c=aide&e_a=ouvrir&e_n=pourquoi%3F' })

    expect(decodeRequest(request)).toMatchObject({ name: 'pourquoi?', context: [] })
  })

  it("lit la valeur d'un événement", () => {
    const request = buildRequest({ queryString: 'rec=1&e_c=import&e_a=valider&e_v=3' })

    expect(decodeRequest(request)).toMatchObject({ kind: 'matomo-event', name: null, value: '3' })
  })

  it('décode une page vue et lit les paramètres de son URL', () => {
    const request = buildRequest({
      queryString:
        'idsite=7&rec=1&action_name=Accueil&url=https%3A%2F%2Fkpilote.modernisation.localhost%2Findicateurs%3Fapp_area%3Dwebapp',
    })

    expect(decodeRequest(request)).toEqual({
      kind: 'matomo-page-view',
      siteId: '7',
      url: 'https://kpilote.modernisation.localhost/indicateurs?app_area=webapp',
      pageTitle: 'Accueil',
      dimensions: [],
      context: [{ key: 'app_area', value: 'webapp' }],
    })
  })

  it('reconnaît piwik.php', () => {
    const request = buildRequest({ path: '/piwik.php', queryString: 'rec=1' })

    expect(decodeRequest(request)).toEqual({
      kind: 'matomo-page-view',
      siteId: null,
      url: null,
      pageTitle: null,
      dimensions: [],
      context: [],
    })
  })

  it('lit les paramètres du corps en x-www-form-urlencoded', () => {
    const request = buildRequest({
      headers: { 'content-type': 'application/x-www-form-urlencoded; charset=UTF-8' },
      body: 'idsite=1&rec=1&e_c=a&e_a=b',
    })

    expect(decodeRequest(request)).toMatchObject({
      kind: 'matomo-event',
      siteId: '1',
      category: 'a',
      action: 'b',
    })
  })

  it("ne lit pas un corps d'un autre type", () => {
    const request = buildRequest({
      headers: { 'content-type': 'application/json' },
      body: 'rec=1&e_c=a&e_a=b',
    })

    expect(decodeRequest(request)).toEqual({ kind: 'raw' })
  })

  it('préfère la query string au corps pour une même clé', () => {
    const request = buildRequest({
      queryString: 'rec=1&e_c=a&e_a=query',
      headers: { 'content-type': 'application/x-www-form-urlencoded' },
      body: 'e_a=body',
    })

    expect(decodeRequest(request)).toMatchObject({ action: 'query' })
  })

  it('rend raw sans rec=1', () => {
    expect(decodeRequest(buildRequest({ queryString: 'idsite=1' }))).toEqual({ kind: 'raw' })
  })

  it('rend raw pour un autre chemin', () => {
    const request = buildRequest({ path: '/v3/smtp/email', queryString: 'rec=1' })

    expect(decodeRequest(request)).toEqual({ kind: 'raw' })
  })

  it('ne lève pas sur un encodage invalide', () => {
    const request = buildRequest({ queryString: 'rec=1&e_c=%E0%A4%A&e_a=x' })

    expect(() => decodeRequest(request)).not.toThrow()
    expect(decodeRequest(request)).toMatchObject({ kind: 'matomo-event', action: 'x' })
  })

  it('ignore une dimension au numéro non entier', () => {
    const request = buildRequest({ queryString: 'rec=1&dimensionX=a&dimension2=b' })

    expect(decodeRequest(request)).toMatchObject({ dimensions: [{ slot: 2, value: 'b' }] })
  })
})

describe('toView', () => {
  it('ajoute le décodage à la requête captée', () => {
    const request: CapturedRequest = {
      id: '1',
      receivedAt: '2026-12-17T13:00:00.000Z',
      source: 'ppg',
      method: 'POST',
      path: '/matomo.php',
      queryString: 'rec=1',
      headers: {},
      body: null,
      bodyTruncated: false,
      duplicateOf: null,
    }

    expect(toView(request)).toEqual({
      ...request,
      decoded: {
        kind: 'matomo-page-view',
        siteId: null,
        url: null,
        pageTitle: null,
        dimensions: [],
        context: [],
      },
    })
  })
})
