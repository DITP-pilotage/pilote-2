import { decodedFieldsOf, headerFieldsOf, queryParamsOf } from '@/client/lib/detailFields'

describe('decodedFieldsOf', () => {
  it("liste les champs d'un événement, une valeur absente devenant un tiret", () => {
    const fields = decodedFieldsOf({
      kind: 'matomo-event',
      siteId: '103',
      category: 'assistant_ia',
      action: 'ouvrir',
      name: 'bouton_flottant',
      value: null,
      url: null,
      pageTitle: null,
      dimensions: [{ slot: 4, value: 'DITP' }],
      context: [{ key: 'source', value: 'dashboard' }],
    })

    expect(fields).toEqual([
      { label: 'Site', value: '103' },
      { label: 'Catégorie', value: 'assistant_ia' },
      { label: 'Action', value: 'ouvrir' },
      { label: 'Nom', value: 'bouton_flottant' },
      { label: 'Valeur', value: '-' },
      { label: 'URL', value: '-' },
      { label: 'Titre de page', value: '-' },
      { label: 'Dimension 4', value: 'DITP' },
      { label: 'Contexte · source', value: 'dashboard' },
    ])
  })

  it("liste les champs d'une page vue", () => {
    const fields = decodedFieldsOf({
      kind: 'matomo-page-view',
      siteId: '7',
      url: 'https://kpilote.modernisation.localhost/indicateurs?app_area=webapp',
      pageTitle: 'Accueil',
      dimensions: [],
      context: [{ key: 'app_area', value: 'webapp' }],
    })

    expect(fields).toEqual([
      { label: 'Site', value: '7' },
      {
        label: 'URL',
        value: 'https://kpilote.modernisation.localhost/indicateurs?app_area=webapp',
      },
      { label: 'Titre de page', value: 'Accueil' },
      { label: "Paramètre d'URL · app_area", value: 'webapp' },
    ])
  })

  it('ne liste rien pour une requête brute', () => {
    expect(decodedFieldsOf({ kind: 'raw' })).toEqual([])
  })
})

describe('queryParamsOf', () => {
  it('liste les paramètres décodés, doublons compris', () => {
    expect(queryParamsOf('rec=1&e_n=a%3Fb%3Dc&tag=x&tag=y')).toEqual([
      { label: 'rec', value: '1' },
      { label: 'e_n', value: 'a?b=c' },
      { label: 'tag', value: 'x' },
      { label: 'tag', value: 'y' },
    ])
  })
})

describe('headerFieldsOf', () => {
  it('liste les en-têtes triés par nom', () => {
    expect(headerFieldsOf({ origin: 'https://x.localhost', accept: '*/*' })).toEqual([
      { label: 'accept', value: '*/*' },
      { label: 'origin', value: 'https://x.localhost' },
    ])
  })
})
