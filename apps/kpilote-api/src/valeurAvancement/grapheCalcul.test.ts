import { type FonctionAgregation } from '@pilote/kpilote-shared/indicateur'
import { describe, expect, it } from 'vitest'

import { buildCube } from '@/axe/cube'
import { type AxeCalcul, type ModaliteCalcul } from '@/axe/modalites'
import { compareBuckets, parseBucket } from '@/framework/bucket'
import { Decimal } from '@/framework/decimal'
import { type IndividuRef } from '@/individu/individuRef'
import { celluleKey, type SaisiesCellule } from '@/valeurAvancement/cellule'
import { buildGrapheCalcul } from '@/valeurAvancement/grapheCalcul'
import {
  computeSerieCellule,
  type PointInterne,
  type SaisieTronquee,
} from '@/valeurAvancement/serieCellule'

// Exemples de la spec multifiltre (§5) et des points à arbitrer de PIL-1963.
// Schémas : https://claude.ai/artifact/TduZuyP6atJ4bMZuQoHQQh

const DATE = '2025-01-01'
const REF_REG = 'ref-reg'
const REF_DEPT = 'ref-dept'

const PACA: IndividuRef = { id: 'paca', publicId: 'REG-93', referentielId: REF_REG }
const D84: IndividuRef = { id: 'd84', publicId: 'DEPT-84', referentielId: REF_DEPT }
const D13: IndividuRef = { id: 'd13', publicId: 'DEPT-13', referentielId: REF_DEPT }

const modalite = (id: string, axeId: string, parentId: string | null = null): ModaliteCalcul => ({
  id,
  publicId: id.toUpperCase(),
  axeId,
  parentId,
})

type Valeur = {
  individu: IndividuRef
  modalites: Record<string, string>
  valeur: number
  date?: string
}

// Construit le graphe à partir de valeurs saisies sur des combinaisons
// complètes (une modalité feuille par axe), à `DATE` sauf mention contraire.
const cube = ({
  fonctionReg,
  axes,
  modalites,
  valeurs,
}: {
  fonctionReg: 'SUM' | 'AVG' | 'NONE'
  axes: ReadonlyArray<AxeCalcul>
  modalites: ReadonlyArray<ModaliteCalcul>
  valeurs: ReadonlyArray<Valeur>
}) => {
  const modalitesByCombinaison = new Map<string, ReadonlyMap<string, string>>()
  const cellules = new Map<string, SaisiesCellule & { saisies: SaisieTronquee[] }>()
  for (const { individu, modalites: modaliteByAxe, valeur, date = DATE } of valeurs) {
    const combinaisonId = Object.values(modaliteByAxe).sort().join(',')
    modalitesByCombinaison.set(combinaisonId, new Map(Object.entries(modaliteByAxe)))
    const key = celluleKey({ individuId: individu.id, combinaisonId })
    const cellule = cellules.get(key) ?? { individuId: individu.id, combinaisonId, saisies: [] }
    cellule.saisies.push({
      bucket: parseBucket(date),
      dateOrigine: parseBucket(date),
      valeur: new Decimal(valeur),
    })
    cellule.saisies.sort((a, b) => compareBuckets(a.bucket, b.bucket))
    cellules.set(key, cellule)
  }
  return buildGrapheCalcul({
    hierarchy: {
      enfantsByParent: new Map([[PACA.id, [D84, D13]]]),
      fonctionAgregationByReferentiel: new Map([[REF_REG, fonctionReg]]),
    },
    cube: buildCube({ axes, modalites }),
    cellules: [...cellules.values()],
    modalitesByCombinaison,
  })
}

const lastPointOf = async (
  { graphe, cellule }: ReturnType<typeof cube>,
  individu: IndividuRef,
  selection: Record<string, string> = {},
): Promise<PointInterne | undefined> =>
  (
    await computeSerieCellule({
      cellule: cellule({ individu, selection: new Map(Object.entries(selection)) }),
      graphe,
      cache: new Map(),
    })
  ).at(-1)

const valeurOf = async (...args: Parameters<typeof lastPointOf>) =>
  (await lastPointOf(...args))?.valeur.toNumber()

// --- Points d'accueil pour 10 000 habitants (point n°1 de PIL-1963) ---------

const OPERATEUR = 'op'
const modalitesOperateur = [modalite('ft', OPERATEUR), modalite('caf', OPERATEUR)]
const valeursPaca: Valeur[] = [
  { individu: D84, modalites: { [OPERATEUR]: 'ft' }, valeur: 1 },
  { individu: D84, modalites: { [OPERATEUR]: 'caf' }, valeur: 2 },
  { individu: D13, modalites: { [OPERATEUR]: 'ft' }, valeur: 3 },
]

describe('buildGrapheCalcul — un axe', () => {
  const paca = (fonctionReg: 'SUM' | 'AVG', fonctionAxe: 'SUM' | 'AVG') =>
    cube({
      fonctionReg,
      axes: [{ id: OPERATEUR, fonction: fonctionAxe }],
      modalites: modalitesOperateur,
      valeurs: valeursPaca,
    })

  it('combine les axes avant la hiérarchie des individus : PACA = (1 + 2 + 3) / 2 = 3', async () => {
    const graphe = paca('AVG', 'SUM')

    expect(await valeurOf(graphe, D84)).toBe(3)
    expect(await valeurOf(graphe, D13)).toBe(3)
    expect(await valeurOf(graphe, PACA)).toBe(3)
  })

  it('moyenne sur les deux : 84 = 1,5, PACA = 2,25', async () => {
    const graphe = paca('AVG', 'AVG')

    expect(await valeurOf(graphe, D84)).toBe(1.5)
    expect(await valeurOf(graphe, PACA)).toBe(2.25)
  })

  it('PACA · France Travail = (1 + 3) / 2 = 2', async () => {
    expect(await valeurOf(paca('AVG', 'SUM'), PACA, { [OPERATEUR]: 'ft' })).toBe(2)
  })

  it('n’attend pas une modalité jamais observée : la CAF ne compte pas dans le 13', async () => {
    const point = await lastPointOf(paca('AVG', 'SUM'), D13)

    expect(point).toMatchObject({
      type: 'derivee',
      couverture: { nbEnfantsAvecValeur: 1, nbEnfantsTotal: 1 },
    })
  })

  it('expose les modalités dans les contributions', async () => {
    const point = await lastPointOf(paca('AVG', 'SUM'), D84)

    expect(point?.type === 'derivee' && point.contributions).toMatchObject([
      { individuPublicId: 'DEPT-84', modalites: ['CAF'], source: 'saisie' },
      { individuPublicId: 'DEPT-84', modalites: ['FT'], source: 'saisie' },
    ])
  })

  it('renvoie une série vide pour une modalité jamais observée de l’individu', async () => {
    expect(await lastPointOf(paca('AVG', 'SUM'), D13, { [OPERATEUR]: 'caf' })).toBeUndefined()
  })

  it('individu saisi (NONE) : « Tous » se calcule à son niveau', async () => {
    const graphe = cube({
      fonctionReg: 'NONE',
      axes: [{ id: OPERATEUR, fonction: 'SUM' }],
      modalites: modalitesOperateur,
      valeurs: [
        ...valeursPaca,
        { individu: PACA, modalites: { [OPERATEUR]: 'ft' }, valeur: 5 },
        { individu: PACA, modalites: { [OPERATEUR]: 'caf' }, valeur: 6 },
      ],
    })

    expect(await valeurOf(graphe, PACA)).toBe(11)
  })
})

// --- Axe imbriqué sur trois niveaux ------------------------------------------

describe('buildGrapheCalcul — axe imbriqué', () => {
  const FRAUDE = 'fraude'
  const graphe = cube({
    fonctionReg: 'SUM',
    axes: [{ id: FRAUDE, fonction: 'SUM' }],
    modalites: [
      modalite('a', FRAUDE),
      modalite('a1', FRAUDE, 'a'),
      modalite('a1x', FRAUDE, 'a1'),
      modalite('a1y', FRAUDE, 'a1'),
      modalite('a2', FRAUDE, 'a'),
      modalite('a2x', FRAUDE, 'a2'),
      modalite('b', FRAUDE),
      modalite('b1', FRAUDE, 'b'),
      modalite('b1x', FRAUDE, 'b1'),
      modalite('b1y', FRAUDE, 'b1'),
    ],
    valeurs: [
      { individu: D84, modalites: { [FRAUDE]: 'a1x' }, valeur: 1 },
      { individu: D84, modalites: { [FRAUDE]: 'a1y' }, valeur: 2 },
      { individu: D84, modalites: { [FRAUDE]: 'a2x' }, valeur: 4 },
      { individu: D84, modalites: { [FRAUDE]: 'b1x' }, valeur: 8 },
    ],
  })

  it('remonte les niveaux : feuille, parent, grand-parent, « Tous »', async () => {
    expect(await valeurOf(graphe, D84, { [FRAUDE]: 'a1x' })).toBe(1)
    expect(await valeurOf(graphe, D84, { [FRAUDE]: 'a1' })).toBe(3)
    expect(await valeurOf(graphe, D84, { [FRAUDE]: 'a' })).toBe(7)
    expect(await valeurOf(graphe, D84)).toBe(15)
  })

  it('ne détaille une modalité parente qu’en ses enfants observés', async () => {
    const point = await lastPointOf(graphe, D84, { [FRAUDE]: 'b1' })

    expect(point).toMatchObject({
      valeur: new Decimal(8),
      couverture: { nbEnfantsAvecValeur: 1, nbEnfantsTotal: 1 },
    })
  })

  it('niveau intermédiaire dont une feuille est vide à une date : manquante, puis report', async () => {
    // a1x saisie en janvier seulement, a1y à partir de mars : les deux sont attendues.
    const withDates = cube({
      fonctionReg: 'SUM',
      axes: [{ id: FRAUDE, fonction: 'SUM' }],
      modalites: [
        modalite('a', FRAUDE),
        modalite('a1', FRAUDE, 'a'),
        modalite('a1x', FRAUDE, 'a1'),
        modalite('a1y', FRAUDE, 'a1'),
      ],
      valeurs: [
        { individu: D84, modalites: { [FRAUDE]: 'a1x' }, valeur: 1, date: '2025-01-01' },
        { individu: D84, modalites: { [FRAUDE]: 'a1y' }, valeur: 2, date: '2025-03-01' },
      ],
    })
    const serieOf = async (selection: Record<string, string>) =>
      computeSerieCellule({
        cellule: withDates.cellule({
          individu: D84,
          selection: new Map(Object.entries(selection)),
        }),
        graphe: withDates.graphe,
        cache: new Map(),
      })

    const [janvier, mars] = await serieOf({ [FRAUDE]: 'a1' })
    expect(janvier).toMatchObject({
      valeur: new Decimal(1),
      couverture: { nbEnfantsAvecValeur: 1, nbEnfantsTotal: 2 },
      contributions: [
        { modalites: ['A1X'], source: 'saisie' },
        { modalites: ['A1Y'], source: 'manquante', valeur: null },
      ],
    })
    expect(mars).toMatchObject({
      valeur: new Decimal(3),
      couverture: { nbEnfantsAvecValeur: 2, nbEnfantsTotal: 2 },
      contributions: [
        { modalites: ['A1X'], valeur: new Decimal(1), dateOrigine: parseBucket('2025-01-01') },
        { modalites: ['A1Y'], valeur: new Decimal(2) },
      ],
    })
    expect((await serieOf({})).map((point) => point.valeur.toNumber())).toEqual([1, 3])
  })
})

// --- Deux axes (point n°2 de PIL-1963) ----------------------------------------

describe('buildGrapheCalcul — deux axes', () => {
  const OP = 'op'
  const FR = 'fr'
  const modalitesDeuxAxes = [
    modalite('orange', OP),
    modalite('sfr', OP),
    modalite('tva', FR),
    modalite('ir', FR),
  ]
  // SFR × IR n'a jamais de valeur dans le 84.
  const valeurs: Valeur[] = [
    { individu: D84, modalites: { [OP]: 'orange', [FR]: 'tva' }, valeur: 10 },
    { individu: D84, modalites: { [OP]: 'sfr', [FR]: 'tva' }, valeur: 30 },
    { individu: D84, modalites: { [OP]: 'orange', [FR]: 'ir' }, valeur: 20 },
  ]
  const operateurFirst = cube({
    fonctionReg: 'SUM',
    axes: [
      { id: OP, fonction: 'AVG' },
      { id: FR, fonction: 'SUM' },
    ],
    modalites: modalitesDeuxAxes,
    valeurs,
  })

  it('combine le premier axe déclaré en premier : opérateurs puis fraude = 40', async () => {
    expect(await valeurOf(operateurFirst, D84)).toBe(40)
  })

  it('dans l’ordre inverse, fraude puis opérateurs = 30', async () => {
    const fraudeFirst = cube({
      fonctionReg: 'SUM',
      axes: [
        { id: FR, fonction: 'SUM' },
        { id: OP, fonction: 'AVG' },
      ],
      modalites: modalitesDeuxAxes,
      valeurs,
    })

    expect(await valeurOf(fraudeFirst, D84)).toBe(30)
  })

  it('sélection partielle : une modalité sur un axe, « Tous » sur l’autre', async () => {
    expect(await valeurOf(operateurFirst, D84, { [FR]: 'tva' })).toBe(20)
    expect(await valeurOf(operateurFirst, D84, { [OP]: 'orange' })).toBe(30)
  })

  it('sélection complète : la saisie', async () => {
    expect(await valeurOf(operateurFirst, D84, { [OP]: 'sfr', [FR]: 'tva' })).toBe(30)
  })
})

// --- Axe sans calcul (NONE, PIL-2152) ----------------------------------------

describe('buildGrapheCalcul — axe sans calcul', () => {
  const AGE = 'age'
  const OP = 'op'
  const modalitesAge = [
    modalite('jeunes', AGE),
    modalite('j1015', AGE, 'jeunes'),
    modalite('j1520', AGE, 'jeunes'),
    modalite('vieux', AGE),
    modalite('v3040', AGE, 'vieux'),
    modalite('v4050', AGE, 'vieux'),
  ]
  const ages = (valeurs: ReadonlyArray<Valeur>) =>
    cube({
      fonctionReg: 'SUM',
      axes: [{ id: AGE, fonction: 'NONE' }],
      modalites: modalitesAge,
      valeurs,
    })

  it('lit chaque niveau tel qu’il est saisi, sans le recalculer', async () => {
    const graphe = ages([
      { individu: D84, modalites: { [AGE]: 'j1015' }, valeur: 10 },
      { individu: D84, modalites: { [AGE]: 'j1520' }, valeur: 20 },
      { individu: D84, modalites: { [AGE]: 'jeunes' }, valeur: 40 },
      { individu: D84, modalites: { [AGE]: 'v3040' }, valeur: 5 },
      { individu: D84, modalites: {}, valeur: 100 },
    ])

    expect(await lastPointOf(graphe, D84)).toMatchObject({
      type: 'saisie',
      valeur: new Decimal(100),
    })
    expect(await valeurOf(graphe, D84, { [AGE]: 'jeunes' })).toBe(40)
    expect(await valeurOf(graphe, D84, { [AGE]: 'j1015' })).toBe(10)
  })

  it('laisse vide un niveau qui n’a pas de saisie, même si ses enfants en ont', async () => {
    const graphe = ages([
      { individu: D84, modalites: { [AGE]: 'v3040' }, valeur: 5 },
      { individu: D84, modalites: { [AGE]: 'v4050' }, valeur: 15 },
    ])

    expect(await lastPointOf(graphe, D84, { [AGE]: 'vieux' })).toBeUndefined()
    expect(await lastPointOf(graphe, D84)).toBeUndefined()
  })

  it('combine la hiérarchie des individus sur la sélection : PACA = 100 + 50', async () => {
    const graphe = ages([
      { individu: D84, modalites: {}, valeur: 100 },
      { individu: D13, modalites: {}, valeur: 50 },
    ])

    expect(await valeurOf(graphe, PACA)).toBe(150)
  })

  it('avec un axe calculé, ne détaille que lui, et lit l’axe sans calcul tel quel', async () => {
    const graphe = cube({
      fonctionReg: 'SUM',
      axes: [
        { id: AGE, fonction: 'NONE' },
        { id: OP, fonction: 'SUM' },
      ],
      modalites: [...modalitesAge, modalite('ft', OP), modalite('caf', OP)],
      valeurs: [
        { individu: D84, modalites: { [OP]: 'ft' }, valeur: 5 },
        { individu: D84, modalites: { [AGE]: 'j1015', [OP]: 'caf' }, valeur: 1 },
      ],
    })

    // La CAF n'a de saisie que sur 10-15 : elle n'est pas attendue sous « Tous » les âges.
    expect(await lastPointOf(graphe, D84)).toMatchObject({
      valeur: new Decimal(5),
      couverture: { nbEnfantsAvecValeur: 1, nbEnfantsTotal: 1 },
    })
    expect(await valeurOf(graphe, D84, { [AGE]: 'j1015' })).toBe(1)
    expect(await lastPointOf(graphe, D84, { [AGE]: 'jeunes' })).toBeUndefined()
  })
})

describe('buildGrapheCalcul — individus déjà résolus', () => {
  it('ne construit rien sous un individu déjà résolu, qui reste une cellule dérivée', () => {
    const REF_PAYS = 'ref-pays'
    const FRANCE: IndividuRef = { id: 'fr', publicId: 'FR', referentielId: REF_PAYS }
    const { graphe, cellule } = buildGrapheCalcul({
      hierarchy: {
        enfantsByParent: new Map([
          [FRANCE.id, [PACA]],
          [PACA.id, [D84, D13]],
        ]),
        fonctionAgregationByReferentiel: new Map<string, FonctionAgregation>([
          [REF_PAYS, 'SUM'],
          [REF_REG, 'SUM'],
        ]),
      },
      cube: buildCube({ axes: [], modalites: [] }),
      cellules: [],
      modalitesByCombinaison: new Map(),
      resolvedIndividuIds: new Set([PACA.id]),
    })

    const france = cellule({ individu: FRANCE })
    const paca = cellule({ individu: PACA })

    expect(graphe.agregationByCellule.get(france.key)?.enfants).toEqual([paca])
    expect(graphe.agregationByCellule.get(paca.key)).toEqual({ fonction: 'SUM', enfants: [] })
    expect(graphe.agregationByCellule.size).toBe(2)
  })
})
