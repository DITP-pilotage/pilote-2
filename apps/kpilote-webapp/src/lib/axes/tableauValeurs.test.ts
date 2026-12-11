import { buildModaliteTree, TOUS_ID } from '@pilote/kpilote-shared/modaliteTree'
import { describe, expect, it } from 'vitest'

import {
  buildCellule,
  buildSeriesByIndividu,
  buildTableauValeursContext,
  celluleLabelOf,
  describeCelluleValeur,
  describeLoadError,
  describeEmptyState,
  DIMENSION_INDIVIDUS,
  DIMENSION_PERIODES,
  initialCollapsed,
  isCelluleDisplayed,
  initialLayout,
  type Layout,
  listCombinaisonsToRead,
  listReads,
  listSerieKeysWhere,
  listPeriodesOfIndividus,
  modalitesOf,
  parseDimension,
  resolveLayout,
  resolvePeriode,
  serieKey,
  withColumns,
  withRows,
} from '@/lib/axes/tableauValeurs'

describe('initialLayout', () => {
  it('part du premier axe en lignes, ou des individus quand l’indicateur n’a pas d’axe', () => {
    expect(initialLayout(2)).toEqual({ rows: 0, columns: DIMENSION_PERIODES })
    expect(initialLayout(0)).toEqual({ rows: DIMENSION_INDIVIDUS, columns: DIMENSION_PERIODES })
  })
})

describe('withRows et withColumns', () => {
  it('échange lignes et colonnes quand on choisit en lignes la dimension en colonnes', () => {
    expect(withRows({ layout: { rows: 0, columns: 1 }, dimension: 1 })).toEqual({
      rows: 1,
      columns: 0,
    })
    expect(withRows({ layout: { rows: 0, columns: 1 }, dimension: 2 })).toEqual({
      rows: 2,
      columns: 1,
    })
  })

  it('échange aussi quand on choisit en colonnes la dimension en lignes', () => {
    expect(
      withColumns({
        layout: { rows: DIMENSION_INDIVIDUS, columns: DIMENSION_PERIODES },
        dimension: DIMENSION_INDIVIDUS,
      }),
    ).toEqual({ rows: DIMENSION_PERIODES, columns: DIMENSION_INDIVIDUS })
  })

  it('met les individus en colonnes à la place des périodes', () => {
    expect(
      withColumns({
        layout: { rows: 0, columns: DIMENSION_PERIODES },
        dimension: DIMENSION_INDIVIDUS,
      }),
    ).toEqual({ rows: 0, columns: DIMENSION_INDIVIDUS })
  })
})

describe('parseDimension', () => {
  it('lit la dimension d’un sélecteur', () => {
    expect(parseDimension(DIMENSION_INDIVIDUS)).toBe(DIMENSION_INDIVIDUS)
    expect(parseDimension(DIMENSION_PERIODES)).toBe(DIMENSION_PERIODES)
    expect(parseDimension('1')).toBe(1)
  })
})

describe('resolveLayout', () => {
  const comparing: Layout = { rows: DIMENSION_INDIVIDUS, columns: 0 }

  it('garde la disposition tant qu’on peut comparer les individus', () => {
    expect(resolveLayout({ layout: comparing, canCompareIndividus: true, axesCount: 1 })).toBe(
      comparing,
    )
  })

  it('revient à la disposition de départ quand on ne peut plus les comparer', () => {
    expect(resolveLayout({ layout: comparing, canCompareIndividus: false, axesCount: 1 })).toEqual(
      initialLayout(1),
    )
  })

  it('ne touche pas une disposition sans individus', () => {
    const layout: Layout = { rows: 0, columns: DIMENSION_PERIODES }

    expect(resolveLayout({ layout, canCompareIndividus: false, axesCount: 1 })).toBe(layout)
  })
})

describe('buildCellule', () => {
  const fixed = { individu: 'DEPT-01', ids: [TOUS_ID, 'TVA', TOUS_ID], periode: '2025-03-01' }

  it('croise deux axes et garde l’individu, la période et la modalité fixés', () => {
    expect(
      buildCellule({ layout: { rows: 2, columns: 0 }, fixed, row: 'FT', column: 'FR' }),
    ).toEqual({ individu: 'DEPT-01', ids: ['FR', 'TVA', 'FT'], periode: '2025-03-01' })
  })

  it('croise les individus et les périodes sur la combinaison fixée', () => {
    expect(
      buildCellule({
        layout: { rows: DIMENSION_INDIVIDUS, columns: DIMENSION_PERIODES },
        fixed,
        row: 'DEPT-02',
        column: '2025-01-01',
      }),
    ).toEqual({ individu: 'DEPT-02', ids: [TOUS_ID, 'TVA', TOUS_ID], periode: '2025-01-01' })
  })
})

describe('listCombinaisonsToRead', () => {
  it('lit la seule combinaison fixée quand les individus croisent les périodes', () => {
    expect(
      listCombinaisonsToRead({
        layout: { rows: DIMENSION_INDIVIDUS, columns: DIMENSION_PERIODES },
        fixedIds: ['FT', TOUS_ID],
        headerIdsOf: () => [],
      }),
    ).toEqual([['FT', TOUS_ID]])
  })

  it('lit une combinaison par modalité affichée quand les individus croisent un axe', () => {
    expect(
      listCombinaisonsToRead({
        layout: { rows: 1, columns: DIMENSION_INDIVIDUS },
        fixedIds: ['FT', TOUS_ID],
        headerIdsOf: () => [TOUS_ID, 'TVA'],
      }),
    ).toEqual([
      ['FT', TOUS_ID],
      ['FT', 'TVA'],
    ])
  })
})

describe('listReads', () => {
  it('lit chaque fratrie à part, par paquets que l’API accepte', () => {
    const departements = Array.from({ length: 101 }, (_, index) => `DEPT-${index}`)

    const reads = listReads({
      combinaisons: [[TOUS_ID]],
      siblingGroups: [['NAT-FR'], departements],
    })

    expect(reads.map((read) => read.individuIds.length)).toEqual([1, 100, 1])
    expect(reads.every((read) => read.ids[0] === TOUS_ID)).toBe(true)
  })
})

describe('listSerieKeysWhere', () => {
  it('repère les cellules des lectures marquées, en cours ou en échec', () => {
    const reads = [
      { ids: [TOUS_ID], individuIds: ['NAT-FR'] },
      { ids: [TOUS_ID], individuIds: ['REG-84', 'REG-11'] },
    ]

    expect([...listSerieKeysWhere({ reads, flags: [false, true] })]).toEqual([
      `REG-84|${TOUS_ID}`,
      `REG-11|${TOUS_ID}`,
    ])
  })
})

describe('buildSeriesByIndividu et listPeriodesOfIndividus', () => {
  it('range les séries lues par individu puis par combinaison, et réunit leurs périodes', () => {
    const point = ({ individu, date }: { individu: string; date: string }) => ({
      indicateur: 'IND',
      individu,
      date,
      valeur: 1,
      type: 'saisie' as const,
    })

    const series = buildSeriesByIndividu([
      {
        ids: ['FT'],
        items: [
          { individu: 'DEPT-02', valeurs: [point({ individu: 'DEPT-02', date: '2025-02-01' })] },
          {
            individu: 'DEPT-01',
            valeurs: [
              point({ individu: 'DEPT-01', date: '2025-03-01' }),
              point({ individu: 'DEPT-01', date: '2025-01-01' }),
            ],
          },
        ],
      },
    ])

    expect(
      series
        .get('DEPT-01')
        ?.get('FT')
        ?.valeurs.map((valeur) => valeur.date),
    ).toEqual(['2025-01-01', '2025-03-01'])
    expect(listPeriodesOfIndividus(series)).toEqual(['2025-01-01', '2025-02-01', '2025-03-01'])
    expect(serieKey({ individu: 'DEPT-01', ids: ['FT'] })).toBe('DEPT-01|FT')
  })
})

describe('isCelluleDisplayed', () => {
  const target = { individu: 'DEPT-01', ids: ['FT', 'TVA'], periode: '2025-01-01' }
  const layout = { rows: DIMENSION_INDIVIDUS, columns: 1 } as const

  it('garde une cellule dont l’individu et la modalité sont affichés', () => {
    expect(
      isCelluleDisplayed({
        layout,
        target,
        visibleIndividuIds: new Set(['REG-84', 'DEPT-01']),
        headerIdsOf: () => [TOUS_ID, 'FISCALE', 'TVA'],
      }),
    ).toBe(true)
  })

  it('écarte une cellule dont l’individu ou la modalité a été replié', () => {
    expect(
      isCelluleDisplayed({
        layout,
        target,
        visibleIndividuIds: new Set(['REG-84']),
        headerIdsOf: () => [TOUS_ID, 'FISCALE', 'TVA'],
      }),
    ).toBe(false)
    expect(
      isCelluleDisplayed({
        layout,
        target,
        visibleIndividuIds: new Set(['REG-84', 'DEPT-01']),
        headerIdsOf: () => [TOUS_ID, 'FISCALE'],
      }),
    ).toBe(false)
  })
})

describe('initialCollapsed', () => {
  it('déplie un petit arbre', () => {
    const tree = buildModaliteTree({
      modalites: [
        { id: 'FISCALE', nom: 'Fiscale', niveau: 1, parent: null },
        { id: 'TVA', nom: 'TVA', niveau: 2, parent: 'FISCALE' },
      ],
    })
    expect(initialCollapsed(tree).size).toBe(0)
  })

  it('replie les parentes du premier niveau d’un grand arbre', () => {
    const feuilles = Array.from({ length: 45 }, (_, index) => ({
      id: `F${index}`,
      nom: `Feuille ${index}`,
      niveau: 2,
      parent: 'FISCALE',
    }))
    const tree = buildModaliteTree({
      modalites: [
        { id: 'FISCALE', nom: 'Fiscale', niveau: 1, parent: null },
        { id: 'SOCIALE', nom: 'Sociale', niveau: 1, parent: null },
        ...feuilles,
      ],
    })
    expect([...initialCollapsed(tree)]).toEqual(['FISCALE'])
  })
})

describe('buildTableauValeursContext', () => {
  it('range les séries par combinaison et réunit les périodes', () => {
    const modalite = (id: string) => ({
      id,
      nom: id,
      niveau: 1,
      parent: null,
      createdAt: '2025-01-01T00:00:00.000Z',
      updatedAt: '2025-01-01T00:00:00.000Z',
    })
    const point = ({ date, valeur }: { date: string; valeur: number }) => ({
      indicateur: 'IND',
      individu: 'D84',
      date,
      valeur,
      type: 'saisie' as const,
    })

    const context = buildTableauValeursContext({
      axes: [
        { id: 'OPERATEUR', nom: 'Opérateur', fonction: 'SUM', modalites: [modalite('FT')] },
        { id: 'TYPE', nom: 'Type', fonction: 'AVG', modalites: [modalite('TVA')] },
      ],
      items: [
        { modalites: ['FT', 'TVA'], valeurs: [point({ date: '2025-02-01', valeur: 2 })] },
        { modalites: ['TVA'], valeurs: [point({ date: '2025-01-01', valeur: 1 })] },
      ],
    })

    expect(context.axes.map((axe) => axe.tree.get(TOUS_ID)?.nom)).toEqual([
      'Tous (Opérateur)',
      'Tous (Type)',
    ])
    expect([...context.series.keys()]).toEqual(['FT|TVA', `${TOUS_ID}|TVA`])
    expect(context.periodes).toEqual(['2025-01-01', '2025-02-01'])
  })
})

describe('celluleLabelOf', () => {
  const { axes } = buildTableauValeursContext({
    axes: [
      {
        id: 'OPERATEUR',
        nom: 'Opérateur',
        fonction: 'SUM',
        modalites: [
          {
            id: 'FT',
            nom: 'France Travail',
            niveau: 1,
            parent: null,
            createdAt: '2025-01-01T00:00:00.000Z',
            updatedAt: '2025-01-01T00:00:00.000Z',
          },
        ],
      },
    ],
    items: [],
  })

  it('nomme l’individu, puis la modalité de chaque axe', () => {
    expect(celluleLabelOf({ axes, ids: ['FT'], individuNom: 'Ain' })).toBe(
      'Ain, Opérateur : France Travail',
    )
    expect(celluleLabelOf({ axes, ids: [TOUS_ID], individuNom: 'Ain' })).toBe(
      'Ain, Tous (Opérateur)',
    )
  })

  it('ne nomme que l’individu quand l’indicateur n’a pas d’axe', () => {
    expect(celluleLabelOf({ axes: [], ids: [], individuNom: 'Ain' })).toBe('Ain')
  })
})

describe('resolvePeriode', () => {
  const periodes = ['2025-01-01', '2025-02-01', '2025-03-01']

  it('montre la période la plus récente tant qu’on n’en a pas choisi', () => {
    expect(resolvePeriode({ periodes, chosen: null })).toBe('2025-03-01')
  })

  it('garde la période choisie quand l’individu a un point à cette date', () => {
    expect(resolvePeriode({ periodes, chosen: '2025-02-01' })).toBe('2025-02-01')
  })

  it('revient à la plus récente quand l’individu n’a rien à la période choisie', () => {
    expect(resolvePeriode({ periodes, chosen: '2024-06-01' })).toBe('2025-03-01')
  })
})

describe('modalitesOf', () => {
  it('garde les modalités fixées d’une combinaison, sans « Tous »', () => {
    expect(modalitesOf(['FT', TOUS_ID, 'TVA'])).toEqual(['FT', 'TVA'])
  })
})

describe('describeLoadError', () => {
  it('reprend le message de l’API quand elle refuse la lecture', () => {
    const body = { code: 'TROP_DE_COMBINAISONS', message: '2 400 combinaisons, au-delà de 2 000.' }

    expect(describeLoadError({ status: 400, body })).toBe(body.message)
  })

  it('ne présume pas de la cause d’une autre erreur', () => {
    expect(describeLoadError({ status: 404, body: null })).toContain('pas disponible')
    expect(describeLoadError({ status: 500, body: null })).toContain('pas pu être chargées')
    expect(describeLoadError({ status: null, body: null })).toContain('pas pu être chargées')
  })
})

describe('describeCelluleValeur', () => {
  const cellule = { value: 42, present: 1, expected: 1, point: null }

  it('dit la valeur et d’où elle vient', () => {
    expect(describeCelluleValeur({ ...cellule, statut: 'saisie' })).toBe('42, valeur saisie')
    expect(describeCelluleValeur({ ...cellule, statut: 'reportee' })).toBe('42, valeur reportée')
    expect(describeCelluleValeur({ ...cellule, statut: 'calculee' })).toBe('42, valeur calculée')
  })

  it('dit la couverture d’une valeur calculée sur une partie de ses enfants', () => {
    expect(describeCelluleValeur({ ...cellule, statut: 'calculee', present: 3, expected: 5 })).toBe(
      '42, valeur calculée, 3 enfants sur 5 ont une valeur',
    )
  })

  it('ne lit pas de nombre quand la cellule n’a pas de valeur', () => {
    expect(describeCelluleValeur({ ...cellule, value: null, statut: 'manquante' })).toBe(
      'pas encore de valeur',
    )
    expect(describeCelluleValeur({ ...cellule, value: null, statut: 'absente' })).toBe(
      'jamais saisie',
    )
  })
})

describe('describeEmptyState', () => {
  const periodes = ['2025-01-01']

  it('laisse la place au tableau quand l’individu a des valeurs', () => {
    expect(describeEmptyState({ isPending: false, error: null, periodes })).toBeNull()
  })

  it('dit que la lecture est en cours', () => {
    expect(describeEmptyState({ isPending: true, error: null, periodes: [] })).toEqual({
      text: 'Chargement des valeurs…',
      tone: 'muted',
    })
  })

  it('dit qu’il n’y a aucune valeur à afficher', () => {
    expect(describeEmptyState({ isPending: false, error: null, periodes: [] })).toEqual({
      text: 'Aucune valeur à afficher.',
      tone: 'muted',
    })
  })

  it('reprend le message d’un échec de lecture', () => {
    const error = { status: 404, body: null }

    expect(describeEmptyState({ isPending: false, error, periodes: [] })).toEqual({
      text: describeLoadError(error),
      tone: 'error',
    })
  })

  it('garde le tableau quand une lecture échoue ou tarde alors que d’autres ont des valeurs', () => {
    const error = { status: 500, body: null }

    expect(describeEmptyState({ isPending: true, error, periodes })).toBeNull()
  })

  it('attend les lectures en cours avant de conclure à un échec ou à l’absence de valeur', () => {
    const error = { status: 500, body: null }

    expect(describeEmptyState({ isPending: true, error, periodes: [] })?.text).toBe(
      'Chargement des valeurs…',
    )
  })
})
