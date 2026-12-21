import { buildRequestIndex } from '@/server/requestIndex'

type IndexableRequest = Parameters<typeof buildRequestIndex>[0]

const buildRequest = (overrides: Partial<IndexableRequest> = {}): IndexableRequest => ({
  source: 'ppg',
  method: 'POST',
  path: '/matomo.php',
  queryString: 'idsite=1&rec=1&e_c=assistant_ia&e_a=ouvrir&e_n=bouton&rand=abc',
  headers: {},
  body: null,
  ...overrides,
})

const fingerprintOf = (overrides: Partial<IndexableRequest> = {}): string =>
  buildRequestIndex(buildRequest(overrides)).fingerprint

describe('buildRequestIndex', () => {
  it('indexe un événement Matomo par son type, sa catégorie et son action', () => {
    expect(buildRequestIndex(buildRequest())).toMatchObject({
      kind: 'matomo-event',
      category: 'assistant_ia',
      action: 'ouvrir',
    })
  })

  it('laisse catégorie et action vides pour une page vue', () => {
    const index = buildRequestIndex(buildRequest({ queryString: 'rec=1&action_name=Accueil' }))

    expect(index).toMatchObject({ kind: 'matomo-page-view', category: null, action: null })
  })

  it('laisse catégorie et action vides pour une requête brute', () => {
    const index = buildRequestIndex(buildRequest({ path: '/v3/smtp/email', queryString: '' }))

    expect(index).toMatchObject({ kind: 'raw', category: null, action: null })
  })

  it("donne la même empreinte à deux envois qui ne diffèrent que par l'anti-cache", () => {
    const first = fingerprintOf()
    const second = fingerprintOf({
      queryString: 'idsite=1&rec=1&e_c=assistant_ia&e_a=ouvrir&e_n=bouton&rand=xyz',
    })

    expect(second).toBe(first)
  })

  it("ignore l'heure locale ajoutée par le tracker officiel", () => {
    const first = fingerprintOf({ queryString: 'rec=1&h=12&m=0&s=7' })
    const second = fingerprintOf({ queryString: 'rec=1&h=12&m=0&s=8' })

    expect(second).toBe(first)
  })

  it('distingue deux événements de nom différent', () => {
    const other = fingerprintOf({
      queryString: 'idsite=1&rec=1&e_c=assistant_ia&e_a=ouvrir&e_n=raccourci&rand=abc',
    })

    expect(other).not.toBe(fingerprintOf())
  })

  it('distingue la source, la méthode, le chemin et le corps', () => {
    const fingerprints = [
      fingerprintOf(),
      fingerprintOf({ source: 'kpilote' }),
      fingerprintOf({ method: 'GET' }),
      fingerprintOf({ path: '/piwik.php' }),
      fingerprintOf({ body: '{"to":"x"}' }),
    ]

    expect(new Set(fingerprints).size).toBe(fingerprints.length)
  })

  it('ne dépend pas des en-têtes', () => {
    expect(fingerprintOf({ headers: { 'user-agent': 'curl' } })).toBe(fingerprintOf())
  })
})
