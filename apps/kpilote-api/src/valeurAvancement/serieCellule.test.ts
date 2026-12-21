import { describe, expect, it } from 'vitest'

import { buildCube } from '@/axe/cube'
import { parseBucket } from '@/framework/bucket'
import { Decimal } from '@/framework/decimal'
import { type IndividuRef } from '@/individu/individuRef'
import { buildGrapheCalcul } from '@/valeurAvancement/grapheCalcul'
import {
  type CelluleRef,
  computeSerieCellule,
  type GrapheCalcul,
  type PointInterne,
  type SaisieTronquee,
} from '@/valeurAvancement/serieCellule'

const decimal = (valeur: number): Decimal => new Decimal(valeur)
const toBucket = parseBucket
const saisie = (bucket: string, valeur: number, dateOrigine = bucket): SaisieTronquee => ({
  bucket: toBucket(bucket),
  dateOrigine: toBucket(dateOrigine),
  valeur: decimal(valeur),
})

const REF_PAYS = 'ref-pays'
const REF_REG = 'ref-reg'
const REF_DEPT = 'ref-dept'

const FRANCE: IndividuRef = { id: 'i-france', publicId: 'FRANCE', referentielId: REF_PAYS }
const REG_N: IndividuRef = { id: 'i-reg-n', publicId: 'REG-N', referentielId: REF_REG }
const REG_S: IndividuRef = { id: 'i-reg-s', publicId: 'REG-S', referentielId: REF_REG }
const DEPT_A: IndividuRef = { id: 'i-dept-a', publicId: 'DEPT-A', referentielId: REF_DEPT }
const DEPT_B: IndividuRef = { id: 'i-dept-b', publicId: 'DEPT-B', referentielId: REF_DEPT }
const DEPT_C: IndividuRef = { id: 'i-dept-c', publicId: 'DEPT-C', referentielId: REF_DEPT }
const DEPT_D: IndividuRef = { id: 'i-dept-d', publicId: 'DEPT-D', referentielId: REF_DEPT }

// Toutes les séries de ces tests visent une même combinaison.
const COMBINAISON = 'combinaison-test'

// Graphe d'un indicateur sans axe, construit comme en production
// (`buildGrapheCalcul`, combinaison vide). Un individu absent de
// `individusReferentiel` n'a pas de référentiel : il est saisi, comme un
// individu dont le référentiel n'est pas lié à l'indicateur.
const buildContext = (input: {
  enfantsByParent?: Record<string, IndividuRef[]>
  fonctionAgregationByReferentiel?: Record<string, 'SUM' | 'AVG' | 'NONE'>
  serieFeuilleByIndividu?: Record<string, SaisieTronquee[]>
  individusReferentiel?: Record<string, string>
}) => {
  const referentiels = input.individusReferentiel ?? {}
  // Le référentiel d'un individu se lit sur lui : chaque test fixe celui qu'il veut.
  const withReferentiel = (individu: IndividuRef): IndividuRef => ({
    ...individu,
    referentielId: referentiels[individu.id] ?? '',
  })
  const saisies = Object.entries(input.serieFeuilleByIndividu ?? {})
  const { graphe, cellule } = buildGrapheCalcul({
    hierarchy: {
      enfantsByParent: new Map(
        Object.entries(input.enfantsByParent ?? {}).map(([parentId, enfants]) => [
          parentId,
          enfants.map(withReferentiel),
        ]),
      ),
      fonctionAgregationByReferentiel: new Map(
        Object.entries(input.fonctionAgregationByReferentiel ?? {}),
      ),
    },
    cube: buildCube({ axes: [], modalites: [] }),
    cellules: saisies.map(([individuId, individuSaisies]) => ({
      individuId,
      combinaisonId: COMBINAISON,
      saisies: individuSaisies,
    })),
    modalitesByCombinaison: new Map(),
  })
  return {
    graphe,
    cellule: ({ individu }: { individu: IndividuRef }): CelluleRef =>
      cellule({ individu: withReferentiel(individu) }),
  }
}

// Série d'un individu avec un cache neuf : rien n'est partagé entre deux appels.
const resolveWithFreshCache = ({
  graphe,
  cellule,
  individu,
}: ReturnType<typeof buildContext> & { individu: IndividuRef }): Promise<
  ReadonlyArray<PointInterne>
> => computeSerieCellule({ cellule: cellule({ individu }), graphe, cache: new Map() })

describe('computeSerieCellule — feuille', () => {
  it('retourne une série vide pour une feuille sans saisies', async () => {
    const { graphe, cellule } = buildContext({ individusReferentiel: { [DEPT_A.id]: REF_DEPT } })
    const cache = new Map<string, ReadonlyArray<PointInterne>>()
    expect(
      await computeSerieCellule({ cellule: cellule({ individu: DEPT_A }), graphe, cache }),
    ).toEqual([])
  })

  it('retourne la série de saisies tronquée pour une feuille', async () => {
    const { graphe, cellule } = buildContext({
      individusReferentiel: { [DEPT_A.id]: REF_DEPT },
      serieFeuilleByIndividu: {
        [DEPT_A.id]: [
          saisie('2025-01-01', 10, '2025-01-18'),
          saisie('2025-02-01', 20, '2025-02-05'),
        ],
      },
    })
    const cache = new Map<string, ReadonlyArray<PointInterne>>()
    const serie = await computeSerieCellule({
      cellule: cellule({ individu: DEPT_A }),
      graphe,
      cache,
    })

    expect(serie).toHaveLength(2)
    expect(serie[0]).toEqual({
      type: 'saisie',
      bucket: toBucket('2025-01-01'),
      dateOrigine: toBucket('2025-01-18'),
      valeur: decimal(10),
    })
    expect(serie[1]).toEqual({
      type: 'saisie',
      bucket: toBucket('2025-02-01'),
      dateOrigine: toBucket('2025-02-05'),
      valeur: decimal(20),
    })
  })

  it('traite une cellule sans fonctionAgregation comme une feuille (lit ses saisies)', async () => {
    const { graphe, cellule } = buildContext({
      individusReferentiel: { [FRANCE.id]: REF_PAYS },
      enfantsByParent: { [FRANCE.id]: [REG_N] },
      fonctionAgregationByReferentiel: { [REF_PAYS]: 'NONE' },
      serieFeuilleByIndividu: {
        [FRANCE.id]: [saisie('2025-01-01', 99)],
      },
    })
    const cache = new Map<string, ReadonlyArray<PointInterne>>()
    const serie = await computeSerieCellule({
      cellule: cellule({ individu: FRANCE }),
      graphe,
      cache,
    })

    expect(serie).toHaveLength(1)
    expect(serie[0]).toMatchObject({ type: 'saisie', valeur: decimal(99) })
  })
})

describe('computeSerieCellule — agrégation 1 niveau', () => {
  it('agrège par bucket avec couverture complète', async () => {
    const { graphe, cellule } = buildContext({
      individusReferentiel: {
        [REG_S.id]: REF_REG,
        [DEPT_A.id]: REF_DEPT,
        [DEPT_B.id]: REF_DEPT,
      },
      enfantsByParent: { [REG_S.id]: [DEPT_A, DEPT_B] },
      fonctionAgregationByReferentiel: { [REF_REG]: 'SUM' },
      serieFeuilleByIndividu: {
        [DEPT_A.id]: [saisie('2025-01-01', 10), saisie('2025-02-01', 15)],
        [DEPT_B.id]: [saisie('2025-01-01', 100), saisie('2025-02-01', 200)],
      },
    })

    const serie = await resolveWithFreshCache({ graphe, cellule, individu: REG_S })

    expect(serie).toHaveLength(2)
    expect(serie[0]).toMatchObject({
      type: 'derivee',
      bucket: toBucket('2025-01-01'),
      valeur: decimal(110),
      fonctionAgregation: 'SUM',
      couverture: { nbEnfantsAvecValeur: 2, nbEnfantsTotal: 2 },
    })
    expect(serie[1]).toMatchObject({
      type: 'derivee',
      bucket: toBucket('2025-02-01'),
      valeur: decimal(215),
      couverture: { nbEnfantsAvecValeur: 2, nbEnfantsTotal: 2 },
    })
  })

  it('émet dès la première valeur connue (combineLatest permissif)', async () => {
    const { graphe, cellule } = buildContext({
      individusReferentiel: {
        [REG_S.id]: REF_REG,
        [DEPT_A.id]: REF_DEPT,
        [DEPT_B.id]: REF_DEPT,
      },
      enfantsByParent: { [REG_S.id]: [DEPT_A, DEPT_B] },
      fonctionAgregationByReferentiel: { [REF_REG]: 'SUM' },
      serieFeuilleByIndividu: {
        [DEPT_A.id]: [saisie('2025-01-01', 10), saisie('2025-03-01', 30)],
        [DEPT_B.id]: [saisie('2025-02-01', 50)],
      },
    })

    const serie = await resolveWithFreshCache({ graphe, cellule, individu: REG_S })

    expect(serie).toHaveLength(3)
    // 2025-01 : seul DEPT-A connu → valeur=10, couverture 1/2
    expect(serie[0]).toMatchObject({
      bucket: toBucket('2025-01-01'),
      valeur: decimal(10),
      couverture: { nbEnfantsAvecValeur: 1, nbEnfantsTotal: 2 },
    })
    expect((serie[0] as { contributions: unknown[] }).contributions).toEqual([
      {
        individuPublicId: 'DEPT-A',
        modalites: [],
        valeur: decimal(10),
        dateOrigine: toBucket('2025-01-01'),
        source: 'saisie',
      },
      {
        individuPublicId: 'DEPT-B',
        modalites: [],
        valeur: null,
        dateOrigine: null,
        source: 'manquante',
      },
    ])
    // 2025-02 : DEPT-A carry-forward (10) + DEPT-B (50) → 60, couverture 2/2
    expect(serie[1]).toMatchObject({
      bucket: toBucket('2025-02-01'),
      valeur: decimal(60),
      couverture: { nbEnfantsAvecValeur: 2, nbEnfantsTotal: 2 },
    })
    // 2025-03 : DEPT-A (30) + DEPT-B carry-forward (50) → 80
    expect(serie[2]).toMatchObject({ bucket: toBucket('2025-03-01'), valeur: decimal(80) })
  })

  it('trie les contributions par publicId', async () => {
    // Enfants déclarés dans un ordre non alphabétique
    const { graphe, cellule } = buildContext({
      individusReferentiel: {
        [REG_S.id]: REF_REG,
        [DEPT_B.id]: REF_DEPT,
        [DEPT_A.id]: REF_DEPT,
      },
      enfantsByParent: { [REG_S.id]: [DEPT_B, DEPT_A] },
      fonctionAgregationByReferentiel: { [REF_REG]: 'SUM' },
      serieFeuilleByIndividu: {
        [DEPT_A.id]: [saisie('2025-01-01', 1)],
        [DEPT_B.id]: [saisie('2025-01-01', 2)],
      },
    })

    const serie = await resolveWithFreshCache({ graphe, cellule, individu: REG_S })
    const contributions = (serie[0] as { contributions: { individuPublicId: string }[] })
      .contributions

    expect(contributions.map((contribution) => contribution.individuPublicId)).toEqual([
      'DEPT-A',
      'DEPT-B',
    ])
  })

  it("n'émet rien si aucun enfant n'a jamais saisi", async () => {
    const { graphe, cellule } = buildContext({
      individusReferentiel: {
        [REG_S.id]: REF_REG,
        [DEPT_A.id]: REF_DEPT,
        [DEPT_B.id]: REF_DEPT,
      },
      enfantsByParent: { [REG_S.id]: [DEPT_A, DEPT_B] },
      fonctionAgregationByReferentiel: { [REF_REG]: 'SUM' },
    })

    expect(await resolveWithFreshCache({ graphe, cellule, individu: REG_S })).toEqual([])
  })

  it('ignore les saisies sur une cellule agrégée (D6 : saisie ignorée si fonctionAgregation)', async () => {
    const { graphe, cellule } = buildContext({
      individusReferentiel: {
        [REG_S.id]: REF_REG,
        [DEPT_A.id]: REF_DEPT,
      },
      enfantsByParent: { [REG_S.id]: [DEPT_A] },
      fonctionAgregationByReferentiel: { [REF_REG]: 'SUM' },
      serieFeuilleByIndividu: {
        [REG_S.id]: [saisie('2025-01-01', 9999)], // saisie parasite sur la cellule agrégée
        [DEPT_A.id]: [saisie('2025-01-01', 42)],
      },
    })

    const serie = await resolveWithFreshCache({ graphe, cellule, individu: REG_S })

    expect(serie).toHaveLength(1)
    expect(serie[0]).toMatchObject({ type: 'derivee', valeur: decimal(42) })
  })
})

describe('computeSerieCellule — agrégation AVG', () => {
  it('calcule la moyenne arithmétique simple sur couverture complète', async () => {
    const { graphe, cellule } = buildContext({
      individusReferentiel: {
        [REG_S.id]: REF_REG,
        [DEPT_A.id]: REF_DEPT,
        [DEPT_B.id]: REF_DEPT,
      },
      enfantsByParent: { [REG_S.id]: [DEPT_A, DEPT_B] },
      fonctionAgregationByReferentiel: { [REF_REG]: 'AVG' },
      serieFeuilleByIndividu: {
        [DEPT_A.id]: [saisie('2025-01-01', 10), saisie('2025-02-01', 20)],
        [DEPT_B.id]: [saisie('2025-01-01', 30), saisie('2025-02-01', 40)],
      },
    })

    const serie = await resolveWithFreshCache({ graphe, cellule, individu: REG_S })

    expect(serie).toHaveLength(2)
    expect(serie[0]).toMatchObject({
      type: 'derivee',
      bucket: toBucket('2025-01-01'),
      valeur: decimal(20), // (10 + 30) / 2
      fonctionAgregation: 'AVG',
      couverture: { nbEnfantsAvecValeur: 2, nbEnfantsTotal: 2 },
    })
    expect(serie[1]).toMatchObject({ bucket: toBucket('2025-02-01'), valeur: decimal(30) }) // (20 + 40) / 2
  })

  it('moyenne sur les enfants connus uniquement (permissif, comme SUM)', async () => {
    const { graphe, cellule } = buildContext({
      individusReferentiel: {
        [REG_S.id]: REF_REG,
        [DEPT_A.id]: REF_DEPT,
        [DEPT_B.id]: REF_DEPT,
      },
      enfantsByParent: { [REG_S.id]: [DEPT_A, DEPT_B] },
      fonctionAgregationByReferentiel: { [REF_REG]: 'AVG' },
      serieFeuilleByIndividu: {
        [DEPT_A.id]: [saisie('2025-01-01', 10)],
        [DEPT_B.id]: [saisie('2025-02-01', 40)],
      },
    })

    const serie = await resolveWithFreshCache({ graphe, cellule, individu: REG_S })

    expect(serie).toHaveLength(2)
    // 2025-01 : seul DEPT-A → moyenne sur 1 = 10, couverture 1/2
    expect(serie[0]).toMatchObject({
      bucket: toBucket('2025-01-01'),
      valeur: decimal(10),
      couverture: { nbEnfantsAvecValeur: 1, nbEnfantsTotal: 2 },
    })
    // 2025-02 : DEPT-A carry-forward (10) + DEPT-B (40) → moyenne 25
    expect(serie[1]).toMatchObject({ bucket: toBucket('2025-02-01'), valeur: decimal(25) })
  })

  it("n'émet rien si aucun enfant n'a jamais saisi (évite la division par zéro)", async () => {
    const { graphe, cellule } = buildContext({
      individusReferentiel: {
        [REG_S.id]: REF_REG,
        [DEPT_A.id]: REF_DEPT,
        [DEPT_B.id]: REF_DEPT,
      },
      enfantsByParent: { [REG_S.id]: [DEPT_A, DEPT_B] },
      fonctionAgregationByReferentiel: { [REF_REG]: 'AVG' },
    })

    expect(await resolveWithFreshCache({ graphe, cellule, individu: REG_S })).toEqual([])
  })

  it('produit une moyenne décimale exacte sur des entiers non divisibles', async () => {
    const { graphe, cellule } = buildContext({
      individusReferentiel: {
        [REG_S.id]: REF_REG,
        [DEPT_A.id]: REF_DEPT,
        [DEPT_B.id]: REF_DEPT,
        [DEPT_C.id]: REF_DEPT,
      },
      enfantsByParent: { [REG_S.id]: [DEPT_A, DEPT_B, DEPT_C] },
      fonctionAgregationByReferentiel: { [REF_REG]: 'AVG' },
      serieFeuilleByIndividu: {
        [DEPT_A.id]: [saisie('2025-01-01', 1)],
        [DEPT_B.id]: [saisie('2025-01-01', 2)],
        [DEPT_C.id]: [saisie('2025-01-01', 2)],
      },
    })

    const serie = await resolveWithFreshCache({ graphe, cellule, individu: REG_S })

    // (1 + 2 + 2) / 3 = 1.6666...
    const valeur = (serie[0] as { valeur: Decimal }).valeur
    expect(valeur.toFixed(4)).toBe('1.6667')
  })
})

describe('computeSerieCellule — agrégation multi-niveaux', () => {
  it('agrège récursivement France (régions agrégées de départements)', async () => {
    const { graphe, cellule } = buildContext({
      individusReferentiel: {
        [FRANCE.id]: REF_PAYS,
        [REG_N.id]: REF_REG,
        [REG_S.id]: REF_REG,
        [DEPT_A.id]: REF_DEPT,
        [DEPT_B.id]: REF_DEPT,
        [DEPT_C.id]: REF_DEPT,
        [DEPT_D.id]: REF_DEPT,
      },
      enfantsByParent: {
        [FRANCE.id]: [REG_N, REG_S],
        [REG_N.id]: [DEPT_A, DEPT_B],
        [REG_S.id]: [DEPT_C, DEPT_D],
      },
      fonctionAgregationByReferentiel: { [REF_PAYS]: 'SUM', [REF_REG]: 'SUM' },
      serieFeuilleByIndividu: {
        [DEPT_A.id]: [saisie('2025-01-01', 1)],
        [DEPT_B.id]: [saisie('2025-01-01', 2)],
        [DEPT_C.id]: [saisie('2025-01-01', 10)],
        [DEPT_D.id]: [saisie('2025-01-01', 20)],
      },
    })

    const serie = await resolveWithFreshCache({ graphe, cellule, individu: FRANCE })

    expect(serie).toHaveLength(1)
    expect(serie[0]).toMatchObject({
      type: 'derivee',
      bucket: toBucket('2025-01-01'),
      valeur: decimal(33),
      couverture: { nbEnfantsAvecValeur: 2, nbEnfantsTotal: 2 },
    })
    // Contributions France = régions, source = 'derivee'
    const contributions = (serie[0] as { contributions: { source: string; valeur: Decimal }[] })
      .contributions
    expect(contributions).toEqual([
      {
        individuPublicId: 'REG-N',
        modalites: [],
        valeur: decimal(3),
        dateOrigine: toBucket('2025-01-01'),
        source: 'derivee',
      },
      {
        individuPublicId: 'REG-S',
        modalites: [],
        valeur: decimal(30),
        dateOrigine: toBucket('2025-01-01'),
        source: 'derivee',
      },
    ])
  })

  it('propage le carry-forward à travers les niveaux', async () => {
    const { graphe, cellule } = buildContext({
      individusReferentiel: {
        [FRANCE.id]: REF_PAYS,
        [REG_N.id]: REF_REG,
        [REG_S.id]: REF_REG,
        [DEPT_A.id]: REF_DEPT,
        [DEPT_C.id]: REF_DEPT,
      },
      enfantsByParent: {
        [FRANCE.id]: [REG_N, REG_S],
        [REG_N.id]: [DEPT_A],
        [REG_S.id]: [DEPT_C],
      },
      fonctionAgregationByReferentiel: { [REF_PAYS]: 'SUM', [REF_REG]: 'SUM' },
      serieFeuilleByIndividu: {
        [DEPT_A.id]: [saisie('2025-01-01', 5)],
        [DEPT_C.id]: [saisie('2025-03-01', 50)],
      },
    })

    const serie = await resolveWithFreshCache({ graphe, cellule, individu: FRANCE })

    expect(serie).toHaveLength(2)
    // 2025-01 : REG-N = 5, REG-S inconnu → 5
    expect(serie[0]).toMatchObject({ bucket: toBucket('2025-01-01'), valeur: decimal(5) })
    // 2025-03 : REG-N (carry-forward 5) + REG-S (50) → 55
    expect(serie[1]).toMatchObject({ bucket: toBucket('2025-03-01'), valeur: decimal(55) })
  })
})

// Nœud d'un indicateur à axes, construit à la main : le moteur ne lit que le
// graphe, il ne sait pas d'où viennent les modalités.
const celluleWithModalites = (individu: IndividuRef, modalites: string[]): CelluleRef => ({
  key: [individu.id, ...modalites].join('~'),
  individuPublicId: individu.publicId,
  modalites,
})

describe('computeSerieCellule — cellules avec modalités', () => {
  it('porte les modalités de chaque enfant dans les contributions, triées après l’individu', async () => {
    // DEPT-A · Tous = FT + CAF : deux enfants du même individu.
    const tous = celluleWithModalites(DEPT_A, [])
    const ft = celluleWithModalites(DEPT_A, ['FT'])
    const caf = celluleWithModalites(DEPT_A, ['CAF'])
    const graphe: GrapheCalcul = {
      agregationByCellule: new Map([[tous.key, { fonction: 'SUM', enfants: [ft, caf] }]]),
      saisiesByCellule: new Map([
        [ft.key, [saisie('2025-01-01', 1)]],
        [caf.key, [saisie('2025-02-01', 2)]],
      ]),
    }

    const serie = await computeSerieCellule({ cellule: tous, graphe, cache: new Map() })

    expect(serie).toHaveLength(2)
    expect(serie[0]).toMatchObject({
      valeur: decimal(1),
      couverture: { nbEnfantsAvecValeur: 1, nbEnfantsTotal: 2 },
    })
    expect((serie[1] as { contributions: unknown[] }).contributions).toEqual([
      {
        individuPublicId: 'DEPT-A',
        modalites: ['CAF'],
        valeur: decimal(2),
        dateOrigine: toBucket('2025-02-01'),
        source: 'saisie',
      },
      {
        individuPublicId: 'DEPT-A',
        modalites: ['FT'],
        valeur: decimal(1),
        dateOrigine: toBucket('2025-01-01'),
        source: 'saisie',
      },
    ])
  })
})

describe('computeSerieCellule — mémoïsation', () => {
  it('retourne la même référence pour une même cellule réinterrogée', async () => {
    const { graphe, cellule } = buildContext({
      individusReferentiel: { [DEPT_A.id]: REF_DEPT },
      serieFeuilleByIndividu: { [DEPT_A.id]: [saisie('2025-01-01', 7)] },
    })
    const cache = new Map<string, ReadonlyArray<PointInterne>>()

    const first = await computeSerieCellule({
      cellule: cellule({ individu: DEPT_A }),
      graphe,
      cache,
    })
    const second = await computeSerieCellule({
      cellule: cellule({ individu: DEPT_A }),
      graphe,
      cache,
    })
    expect(second).toBe(first)
  })

  it("partage la série d'un enfant entre deux appels parents distincts", async () => {
    const { graphe, cellule } = buildContext({
      individusReferentiel: {
        [FRANCE.id]: REF_PAYS,
        [REG_S.id]: REF_REG,
        [DEPT_A.id]: REF_DEPT,
      },
      enfantsByParent: {
        [FRANCE.id]: [REG_S],
        [REG_S.id]: [DEPT_A],
      },
      fonctionAgregationByReferentiel: { [REF_PAYS]: 'SUM', [REF_REG]: 'SUM' },
      serieFeuilleByIndividu: { [DEPT_A.id]: [saisie('2025-01-01', 12)] },
    })
    const cache = new Map<string, ReadonlyArray<PointInterne>>()

    await computeSerieCellule({ cellule: cellule({ individu: REG_S }), graphe, cache })
    const sizeBefore = cache.size

    await computeSerieCellule({ cellule: cellule({ individu: FRANCE }), graphe, cache })
    // Cache : REG_S et DEPT_A déjà présents avant l'appel FRANCE, qui n'ajoute que France.
    expect(cache.has(cellule({ individu: DEPT_A }).key)).toBe(true)
    expect(cache.has(cellule({ individu: REG_S }).key)).toBe(true)
    expect(cache.has(cellule({ individu: FRANCE }).key)).toBe(true)
    expect(cache.size).toBe(sizeBefore + 1)
  })
})
