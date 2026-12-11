import { describe, expect, it } from 'vitest'

import { TOUS_ID } from './modaliteTree'
import { type ValeurAvancementApiModel } from './valeurAvancement'
import {
  buildAxeIndexByModalite,
  buildSeriesByCombinaison,
  combinaisonKey,
  explainCellule,
  findContributions,
  listPeriodes,
  resolveCellule,
  toCombinaisonIds,
} from './valeursCombinaison'

const axes = [
  { modalites: [{ id: 'FT' }, { id: 'CAF' }] },
  { modalites: [{ id: 'FISCALE' }, { id: 'TVA' }, { id: 'SOCIALE' }] },
]
const axeIndexByModalite = buildAxeIndexByModalite(axes)

const saisie = ({ date, valeur }: { date: string; valeur: number }): ValeurAvancementApiModel => ({
  indicateur: 'IND',
  individu: 'D84',
  date,
  valeur,
  type: 'saisie',
})

const derivee = ({
  date,
  valeur,
  individu = 'D84',
  contributions,
}: {
  date: string
  valeur: number
  individu?: string
  contributions: Array<{ individu?: string; modalites?: string[]; valeur: number | null }>
}): ValeurAvancementApiModel => ({
  indicateur: 'IND',
  individu,
  date,
  valeur,
  type: 'derivee',
  fonctionAgregation: 'SUM',
  contributions: contributions.map((contribution) => ({
    individu: contribution.individu ?? individu,
    valeur: contribution.valeur,
    date: contribution.valeur === null ? null : date,
    source: contribution.valeur === null ? 'manquante' : 'saisie',
    ...(contribution.modalites ? { modalites: contribution.modalites } : {}),
  })),
  couverture: {
    nbEnfantsAvecValeur: contributions.filter((contribution) => contribution.valeur !== null)
      .length,
    nbEnfantsTotal: contributions.length,
  },
})

describe('toCombinaisonIds', () => {
  it('place chaque modalité sur son axe, « Tous » ailleurs', () => {
    expect(toCombinaisonIds({ modalites: ['SOCIALE'], axeIndexByModalite, axesCount: 2 })).toEqual([
      TOUS_ID,
      'SOCIALE',
    ])
    expect(toCombinaisonIds({ modalites: [], axeIndexByModalite, axesCount: 2 })).toEqual([
      TOUS_ID,
      TOUS_ID,
    ])
  })
})

describe('buildSeriesByCombinaison et listPeriodes', () => {
  it('indexe les séries par combinaison et réunit leurs dates', () => {
    const series = buildSeriesByCombinaison({
      items: [
        {
          modalites: ['FT', 'TVA'],
          valeurs: [
            saisie({ date: '2025-03-01', valeur: 5 }),
            saisie({ date: '2025-01-01', valeur: 1 }),
          ],
        },
        { modalites: ['CAF', 'SOCIALE'], valeurs: [saisie({ date: '2025-02-01', valeur: 2 })] },
      ],
      axeIndexByModalite,
      axesCount: 2,
    })

    const serie = series.get(combinaisonKey(['FT', 'TVA']))
    expect(serie?.ids).toEqual(['FT', 'TVA'])
    expect(serie?.valeurs.map((point) => point.date)).toEqual(['2025-01-01', '2025-03-01'])
    expect(listPeriodes(series)).toEqual(['2025-01-01', '2025-02-01', '2025-03-01'])
  })

  it('écarte une série dont une modalité est inconnue des axes', () => {
    const series = buildSeriesByCombinaison({
      items: [
        { modalites: ['TVA'], valeurs: [saisie({ date: '2025-01-01', valeur: 9 })] },
        { modalites: ['INCONNUE', 'TVA'], valeurs: [saisie({ date: '2025-01-01', valeur: 1 })] },
      ],
      axeIndexByModalite,
      axesCount: 2,
    })

    expect([...series.keys()]).toEqual([combinaisonKey([TOUS_ID, 'TVA'])])
    expect(series.get(combinaisonKey([TOUS_ID, 'TVA']))?.valeurs[0]?.valeur).toBe(9)
  })
})

describe('resolveCellule', () => {
  const valeurs = [
    saisie({ date: '2025-02-01', valeur: 4 }),
    saisie({ date: '2025-04-01', valeur: 6 }),
  ]

  it('distingue saisie, reportée, manquante et absente', () => {
    expect(resolveCellule({ valeurs, periode: '2025-02-01' })).toMatchObject({
      value: 4,
      statut: 'saisie',
    })
    expect(resolveCellule({ valeurs, periode: '2025-03-01' })).toMatchObject({
      value: 4,
      statut: 'reportee',
    })
    expect(resolveCellule({ valeurs, periode: '2025-01-01' })).toMatchObject({
      value: null,
      statut: 'manquante',
    })
    expect(resolveCellule({ valeurs: undefined, periode: '2025-01-01' })).toMatchObject({
      value: null,
      statut: 'absente',
    })
  })

  it('reprend la valeur et la couverture calculées par l’API', () => {
    const point = derivee({
      date: '2025-01-01',
      valeur: 4,
      contributions: [
        { modalites: ['FT', 'SOCIALE'], valeur: 4 },
        { modalites: ['CAF', 'SOCIALE'], valeur: null },
      ],
    })

    expect(resolveCellule({ valeurs: [point], periode: '2025-02-01' })).toEqual({
      value: 4,
      statut: 'calculee',
      present: 1,
      expected: 2,
      point,
    })
  })
})

describe('explainCellule', () => {
  it('trouve l’axe descendu par l’API et la combinaison de chaque terme', () => {
    const point = derivee({
      date: '2025-01-01',
      valeur: 4,
      contributions: [
        { modalites: ['FT', 'SOCIALE'], valeur: 4 },
        { modalites: ['CAF', 'SOCIALE'], valeur: null },
      ],
    })
    const cellule = resolveCellule({ valeurs: [point], periode: '2025-01-01' })

    const explication = explainCellule({
      cellule,
      ids: [TOUS_ID, 'SOCIALE'],
      axeIndexByModalite,
      read: findContributions({ valeurs: [point], individu: 'D84', date: '2025-01-01' }),
    })

    expect(explication).toMatchObject({
      kind: 'axe',
      axeIndex: 0,
      fonction: 'SUM',
      termes: [
        { ids: ['FT', 'SOCIALE'], valeur: 4, source: 'saisie' },
        { ids: ['CAF', 'SOCIALE'], valeur: null, source: 'manquante' },
      ],
    })
  })

  it('reconnaît un individu calculé à partir de ses individus enfants', () => {
    const point = derivee({
      date: '2025-01-01',
      valeur: 3,
      individu: 'PACA',
      contributions: [
        { individu: 'D84', modalites: ['FT'], valeur: 1 },
        { individu: 'D13', modalites: ['FT'], valeur: 2 },
      ],
    })
    const cellule = resolveCellule({ valeurs: [point], periode: '2025-01-01' })

    const read = findContributions({ valeurs: [point], individu: 'PACA', date: '2025-01-01' })

    expect(
      explainCellule({ cellule, ids: ['FT', TOUS_ID], axeIndexByModalite, read }),
    ).toMatchObject({
      kind: 'individus',
      termes: [
        { individu: 'D84', ids: ['FT', TOUS_ID] },
        { individu: 'D13', ids: ['FT', TOUS_ID] },
      ],
    })
  })

  it('explique une saisie reportée par la date de sa source', () => {
    const cellule = resolveCellule({
      valeurs: [saisie({ date: '2025-01-01', valeur: 7 })],
      periode: '2025-03-01',
    })

    expect(
      explainCellule({
        cellule,
        ids: ['FT', 'TVA'],
        axeIndexByModalite,
        read: { status: 'pending' },
      }),
    ).toEqual({
      kind: 'reportee',
      date: '2025-01-01',
      valeur: 7,
    })
  })

  it('attend les contributions d’une valeur calculée avant de l’expliquer', () => {
    const point = derivee({ date: '2025-01-01', valeur: 4, contributions: [{ valeur: 4 }] })
    const cellule = resolveCellule({ valeurs: [point], periode: '2025-01-01' })

    expect(
      explainCellule({
        cellule,
        ids: [TOUS_ID, TOUS_ID],
        axeIndexByModalite,
        read: { status: 'pending' },
      }),
    ).toEqual({ kind: 'pending' })
  })

  it('signale des contributions introuvables au lieu d’attendre sans fin', () => {
    const point = derivee({ date: '2025-01-01', valeur: 4, contributions: [{ valeur: 4 }] })
    const cellule = resolveCellule({ valeurs: [point], periode: '2025-01-01' })

    const read = findContributions({ valeurs: [point], individu: 'D84', date: '2025-02-01' })

    expect(explainCellule({ cellule, ids: [TOUS_ID, TOUS_ID], axeIndexByModalite, read })).toEqual({
      kind: 'unavailable',
    })
  })
})

describe('findContributions', () => {
  it('ne lit que le point de l’individu demandé', () => {
    const valeurs = [
      derivee({ date: '2025-01-01', valeur: 1, individu: 'D13', contributions: [{ valeur: 1 }] }),
      derivee({ date: '2025-01-01', valeur: 2, individu: 'D84', contributions: [{ valeur: 2 }] }),
    ]

    expect(findContributions({ valeurs, individu: 'D84', date: '2025-01-01' })).toMatchObject({
      status: 'loaded',
      contributions: [{ individu: 'D84', valeur: 2 }],
    })
  })
})
