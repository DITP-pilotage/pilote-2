import { groupBy, mapValues } from 'es-toolkit'
import { describe, expect, it } from 'vitest'

import { formatBucket, parseBucket } from '@/framework/bucket'
import { Decimal } from '@/framework/decimal'
import { db } from '@/framework/persistence/dbStore'
import {
  getPremieresValeursTronqueesForIndividus,
  getValeursTronqueesForIndividus,
} from '@/generated/prisma/sql'
import { loadIndividusByPublicId } from '@/indicateur/loadIndicateurIndividuContext'
import { fixtures } from '@/test/fixtures'
import { integrationTest } from '@/test/integrationTest'
import {
  testAxeId,
  testDeptId,
  testDeptIds,
  testIndicateurId,
  testIndividuId,
  testModaliteId,
  testReferentielId,
  testReferentielIds,
  testRegId,
  testRegIds,
} from '@/test/randomIds'
import { loadFirstPoints, loadSeriesByIndividu } from '@/valeurAvancement/loadSeries'
import { type PointInterne } from '@/valeurAvancement/serieCellule'
import { keepLastPoints } from '@/valeurAvancement/serieWindow'

type Cibles = { indicateur: string; cibles: ReadonlyArray<string> }

const loadCibles = async ({ indicateur, cibles }: Cibles) => {
  const { id: indicateurId } = await db().indicateur.findUniqueOrThrow({
    where: { publicId: indicateur },
  })
  const individusCibles = await loadIndividusByPublicId(cibles)
  const cibleOf = (publicId: string) => {
    const cible = individusCibles.find((individu) => individu.publicId === publicId)
    if (!cible) throw new Error(`Cible inconnue : ${publicId}`)
    return cible
  }
  return { indicateurId, individusCibles, cibleOf }
}

// Résout les séries des cibles et rend un accès par publicId.
const resolveSeries = async ({
  lastPointCount = null,
  ...params
}: Cibles & { lastPointCount?: number | null }): Promise<
  (publicId: string) => ReadonlyArray<PointInterne>
> => {
  const { indicateurId, individusCibles, cibleOf } = await loadCibles(params)
  const { serieOf } = await loadSeriesByIndividu({
    indicateurId,
    individusCibles,
    dateTrunc: 'month',
    lastPointCount,
  })
  return (publicId) => serieOf(cibleOf(publicId))
}

// Charge le premier point des cibles et rend un accès par publicId.
const resolveFirstPoints = async (
  params: Cibles,
): Promise<(publicId: string) => PointInterne | null> => {
  const { indicateurId, individusCibles, cibleOf } = await loadCibles(params)
  const firstPointByIndividu = await loadFirstPoints({
    indicateurId,
    individusCibles,
    dateTrunc: 'month',
  })
  return (publicId) => firstPointByIndividu.get(cibleOf(publicId).id) ?? null
}

const summarize = (serie: ReadonlyArray<PointInterne>) =>
  serie.map((point) => ({
    date: formatBucket(point.bucket),
    valeur: point.valeur.toNumber(),
    type: point.type,
  }))

// Une région qui somme deux départements, dont les saisies ne tombent pas les
// mêmes mois : chaque point de la région reporte la dernière valeur connue de
// l'autre département.
const regionAuxSaisiesDecalees = async () => {
  const indicateur = testIndicateurId()
  const [refReg, refDept] = testReferentielIds(2)
  const region = testRegId()
  const [deptA, deptB] = testDeptIds(2)
  await fixtures.indicateurReferentiel(
    {
      indicateur: { publicId: indicateur },
      referentiel: { publicId: refReg },
      fonctionAgregation: 'SUM',
    },
    {
      indicateur: { publicId: indicateur },
      referentiel: { publicId: refDept },
      fonctionAgregation: 'NONE',
    },
  )
  await fixtures.relation(
    {
      parent: { publicId: region, referentiel: { publicId: refReg } },
      child: { publicId: deptA, referentiel: { publicId: refDept } },
    },
    {
      parent: { publicId: region },
      child: { publicId: deptB, referentiel: { publicId: refDept } },
    },
  )
  const saisie = (individu: string, date: string, valeur: number) => ({
    indicateur: { publicId: indicateur },
    individu: { publicId: individu },
    date,
    valeur,
  })
  await fixtures.valeurAvancement(
    saisie(deptA, '2025-01-01', 10),
    saisie(deptA, '2025-02-01', 20),
    saisie(deptA, '2025-04-01', 40),
    saisie(deptB, '2025-01-01', 1),
    saisie(deptB, '2025-03-01', 3),
  )
  return { indicateur, region, deptA, deptB }
}

describe.concurrent('loadSeriesByIndividu', () => {
  it(
    'calcule un individu agrégé à partir des saisies de ses enfants',
    integrationTest(async () => {
      const { indicateur, region } = await regionAuxSaisiesDecalees()

      const serieOf = await resolveSeries({ indicateur, cibles: [region] })

      expect(summarize(serieOf(region))).toEqual([
        { date: '2025-01-01', valeur: 11, type: 'derivee' },
        { date: '2025-02-01', valeur: 21, type: 'derivee' },
        { date: '2025-03-01', valeur: 23, type: 'derivee' },
        { date: '2025-04-01', valeur: 43, type: 'derivee' },
      ])
    }),
  )

  it(
    'avec lastPointCount, rend les derniers points de la série entière',
    integrationTest(async () => {
      const { indicateur, region } = await regionAuxSaisiesDecalees()
      const fullSerie = (await resolveSeries({ indicateur, cibles: [region] }))(region)

      const serieOfLastTwo = await resolveSeries({
        indicateur,
        cibles: [region],
        lastPointCount: 2,
      })
      const serieOfLastOne = await resolveSeries({
        indicateur,
        cibles: [region],
        lastPointCount: 1,
      })

      // Contributions et couverture comprises : le report lit la dernière
      // valeur de chaque enfant, même plus ancienne que les points gardés.
      expect(serieOfLastTwo(region)).toEqual(fullSerie.slice(-2))
      expect(serieOfLastOne(region)).toEqual(fullSerie.slice(-1))
    }),
  )

  it(
    'avec lastPointCount, rend le dernier point d’un indicateur à axes',
    integrationTest(async () => {
      const indicateur = testIndicateurId()
      const dept = testDeptId()
      const axe = { publicId: testAxeId() }
      const [ft, caf] = [testModaliteId(), testModaliteId()]
      await fixtures.modalite(
        { publicId: ft, nom: 'France Travail', niveau: { axe } },
        { publicId: caf, nom: 'CAF', niveau: { axe } },
      )
      await fixtures.indicateurAxe({ indicateur: { publicId: indicateur }, axe, fonction: 'SUM' })
      const saisie = (modalite: string, date: string, valeur: number) => ({
        indicateur: { publicId: indicateur },
        individu: {
          publicId: dept,
          referentiel: { publicId: testReferentielId(), nom: 'Départements' },
        },
        date,
        valeur,
        combinaison: { modalites: [{ publicId: modalite }] },
      })
      await fixtures.valeurAvancement(saisie(ft, '2025-01-01', 1))
      await fixtures.valeurAvancement(
        { ...saisie(ft, '2025-03-01', 3), individu: { publicId: dept } },
        { ...saisie(caf, '2025-02-01', 2), individu: { publicId: dept } },
      )
      const fullSerie = (await resolveSeries({ indicateur, cibles: [dept] }))(dept)

      const serieOfLastOne = await resolveSeries({ indicateur, cibles: [dept], lastPointCount: 1 })

      expect(summarize(fullSerie)).toEqual([
        { date: '2025-01-01', valeur: 1, type: 'derivee' },
        { date: '2025-02-01', valeur: 3, type: 'derivee' },
        { date: '2025-03-01', valeur: 5, type: 'derivee' },
      ])
      expect(serieOfLastOne(dept)).toEqual(fullSerie.slice(-1))
    }),
  )

  it(
    'lit les saisies d’un individu dont le référentiel n’agrège pas, sans ses enfants',
    integrationTest(async () => {
      const indicateur = testIndicateurId()
      const [refReg, refDept] = testReferentielIds(2)
      const region = testRegId()
      const dept = testDeptId()
      await fixtures.indicateurReferentiel({
        indicateur: { publicId: indicateur },
        referentiel: { publicId: refReg },
        fonctionAgregation: 'NONE',
      })
      await fixtures.relation({
        parent: { publicId: region, referentiel: { publicId: refReg } },
        child: { publicId: dept, referentiel: { publicId: refDept } },
      })
      await fixtures.valeurAvancement(
        {
          indicateur: { publicId: indicateur },
          individu: { publicId: region },
          date: '2025-01-01',
          valeur: 99,
        },
        {
          indicateur: { publicId: indicateur },
          individu: { publicId: dept },
          date: '2025-01-01',
          valeur: 5,
        },
      )

      const serieOf = await resolveSeries({ indicateur, cibles: [region] })

      expect(summarize(serieOf(region))).toEqual([
        { date: '2025-01-01', valeur: 99, type: 'saisie' },
      ])
    }),
  )

  it(
    'garde la série d’un enfant demandé en même temps que son parent',
    integrationTest(async () => {
      const { indicateur, region, deptA } = await regionAuxSaisiesDecalees()

      const serieOf = await resolveSeries({ indicateur, cibles: [region, deptA] })

      expect(summarize(serieOf(deptA))).toEqual([
        { date: '2025-01-01', valeur: 10, type: 'saisie' },
        { date: '2025-02-01', valeur: 20, type: 'saisie' },
        { date: '2025-04-01', valeur: 40, type: 'saisie' },
      ])
      expect(summarize(serieOf(region)).at(-1)).toEqual({
        date: '2025-04-01',
        valeur: 43,
        type: 'derivee',
      })
    }),
  )

  it(
    'ne charge que les dernières saisies de chaque cellule quand lastPointCount est donné',
    integrationTest(async () => {
      const { indicateur, deptA, deptB } = await regionAuxSaisiesDecalees()
      const { id: indicateurId } = await db().indicateur.findUniqueOrThrow({
        where: { publicId: indicateur },
      })
      const individus = await loadIndividusByPublicId([deptA, deptB])
      const publicIdById = new Map(individus.map((individu) => [individu.id, individu.publicId]))

      const rows = await db().$queryRawTyped(
        getValeursTronqueesForIndividus(
          [indicateurId],
          individus.map((individu) => individu.id),
          'month',
          null,
          2,
        ),
      )

      // Les deux dernières de chaque département, de la plus ancienne à la plus
      // récente : le moteur lit les saisies d'une cellule dans cet ordre.
      const bucketsByIndividu = mapValues(
        groupBy(rows, (row) => publicIdById.get(row.individuId) ?? ''),
        (saisies) => saisies.map((row) => row.bucket),
      )
      expect(bucketsByIndividu).toEqual({
        [deptA]: ['2025-02-01', '2025-04-01'],
        [deptB]: ['2025-01-01', '2025-03-01'],
      })
    }),
  )
})

describe.concurrent('loadFirstPoints', () => {
  it(
    'rend le premier point d’un individu saisi',
    integrationTest(async () => {
      const { indicateur, deptA } = await regionAuxSaisiesDecalees()

      const firstPointOf = await resolveFirstPoints({ indicateur, cibles: [deptA] })

      expect(firstPointOf(deptA)).toMatchObject({ type: 'saisie', valeur: new Decimal(10) })
      expect(formatBucket(firstPointOf(deptA)!.bucket)).toBe('2025-01-01')
    }),
  )

  it(
    'rend le premier point d’un agrégat, même quand un seul enfant est renseigné à cette date',
    integrationTest(async () => {
      const indicateur = testIndicateurId()
      const [refReg, refDept] = testReferentielIds(2)
      const region = testRegId()
      const [deptA, deptB] = testDeptIds(2)
      await fixtures.indicateurReferentiel(
        {
          indicateur: { publicId: indicateur },
          referentiel: { publicId: refReg },
          fonctionAgregation: 'SUM',
        },
        {
          indicateur: { publicId: indicateur },
          referentiel: { publicId: refDept },
          fonctionAgregation: 'NONE',
        },
      )
      await fixtures.relation(
        {
          parent: { publicId: region, referentiel: { publicId: refReg } },
          child: { publicId: deptA, referentiel: { publicId: refDept } },
        },
        {
          parent: { publicId: region },
          child: { publicId: deptB, referentiel: { publicId: refDept } },
        },
      )
      const saisie = ({
        individu,
        date,
        valeur,
      }: {
        individu: string
        date: string
        valeur: number
      }) => ({
        indicateur: { publicId: indicateur },
        individu: { publicId: individu },
        date,
        valeur,
      })
      await fixtures.valeurAvancement(
        saisie({ individu: deptA, date: '2025-01-01', valeur: 100 }),
        saisie({ individu: deptA, date: '2025-06-01', valeur: 80 }),
        saisie({ individu: deptA, date: '2025-09-01', valeur: 60 }),
        saisie({ individu: deptB, date: '2025-06-01', valeur: 120 }),
        saisie({ individu: deptB, date: '2025-09-01', valeur: 100 }),
      )
      const fullSerie = (await resolveSeries({ indicateur, cibles: [region] }))(region)

      const firstPointOf = await resolveFirstPoints({ indicateur, cibles: [region] })

      expect(summarize(fullSerie)).toEqual([
        { date: '2025-01-01', valeur: 100, type: 'derivee' },
        { date: '2025-06-01', valeur: 200, type: 'derivee' },
        { date: '2025-09-01', valeur: 160, type: 'derivee' },
      ])
      // Contributions et couverture comprises.
      expect(firstPointOf(region)).toEqual(fullSerie[0])
    }),
  )

  it(
    'rend le premier point d’un agrégat d’agrégats',
    integrationTest(async () => {
      const indicateur = testIndicateurId()
      const [refNat, refReg, refDept] = testReferentielIds(3)
      const national = testIndividuId()
      const [regionA, regionB] = testRegIds(2)
      const [deptA, deptB] = testDeptIds(2)
      await fixtures.indicateurReferentiel(
        {
          indicateur: { publicId: indicateur },
          referentiel: { publicId: refNat },
          fonctionAgregation: 'SUM',
        },
        {
          indicateur: { publicId: indicateur },
          referentiel: { publicId: refReg },
          fonctionAgregation: 'SUM',
        },
        {
          indicateur: { publicId: indicateur },
          referentiel: { publicId: refDept },
          fonctionAgregation: 'NONE',
        },
      )
      await fixtures.relation(
        {
          parent: { publicId: national, referentiel: { publicId: refNat } },
          child: { publicId: regionA, referentiel: { publicId: refReg } },
        },
        {
          parent: { publicId: national },
          child: { publicId: regionB, referentiel: { publicId: refReg } },
        },
        {
          parent: { publicId: regionA },
          child: { publicId: deptA, referentiel: { publicId: refDept } },
        },
        {
          parent: { publicId: regionB },
          child: { publicId: deptB, referentiel: { publicId: refDept } },
        },
      )
      const saisie = ({
        individu,
        date,
        valeur,
      }: {
        individu: string
        date: string
        valeur: number
      }) => ({
        indicateur: { publicId: indicateur },
        individu: { publicId: individu },
        date,
        valeur,
      })
      // Chaque département a une saisie du milieu, que la lecture limitée ne charge
      // pas : les points intermédiaires des régions et du national seraient faux.
      await fixtures.valeurAvancement(
        saisie({ individu: deptA, date: '2025-01-01', valeur: 100 }),
        saisie({ individu: deptA, date: '2025-02-01', valeur: 95 }),
        saisie({ individu: deptA, date: '2025-04-01', valeur: 90 }),
        saisie({ individu: deptB, date: '2025-02-01', valeur: 50 }),
        saisie({ individu: deptB, date: '2025-03-01', valeur: 45 }),
        saisie({ individu: deptB, date: '2025-04-01', valeur: 40 }),
      )
      const fullSerie = (await resolveSeries({ indicateur, cibles: [national] }))(national)

      const firstPointOf = await resolveFirstPoints({ indicateur, cibles: [national] })

      expect(summarize(fullSerie)).toEqual([
        { date: '2025-01-01', valeur: 100, type: 'derivee' },
        { date: '2025-02-01', valeur: 145, type: 'derivee' },
        { date: '2025-03-01', valeur: 140, type: 'derivee' },
        { date: '2025-04-01', valeur: 130, type: 'derivee' },
      ])
      expect(firstPointOf(national)).toEqual(fullSerie[0])
    }),
  )

  it(
    'rend le premier point d’un indicateur à axes',
    integrationTest(async () => {
      const indicateur = testIndicateurId()
      const dept = testDeptId()
      const axe = { publicId: testAxeId() }
      const [ft, caf] = [testModaliteId(), testModaliteId()]
      await fixtures.modalite(
        { publicId: ft, nom: 'France Travail', niveau: { axe } },
        { publicId: caf, nom: 'CAF', niveau: { axe } },
      )
      await fixtures.indicateurAxe({ indicateur: { publicId: indicateur }, axe, fonction: 'SUM' })
      await fixtures.individu({
        publicId: dept,
        referentiel: { publicId: testReferentielId(), nom: 'Départements' },
      })
      const saisie = ({
        modalite,
        date,
        valeur,
      }: {
        modalite: string
        date: string
        valeur: number
      }) => ({
        indicateur: { publicId: indicateur },
        individu: { publicId: dept },
        date,
        valeur,
        combinaison: { modalites: [{ publicId: modalite }] },
      })
      // Chaque modalité a une saisie du milieu, que la lecture limitée ne charge pas.
      await fixtures.valeurAvancement(
        saisie({ modalite: ft, date: '2025-01-01', valeur: 1 }),
        saisie({ modalite: ft, date: '2025-02-01', valeur: 5 }),
        saisie({ modalite: ft, date: '2025-03-01', valeur: 3 }),
        saisie({ modalite: caf, date: '2025-02-01', valeur: 2 }),
        saisie({ modalite: caf, date: '2025-03-01', valeur: 6 }),
        saisie({ modalite: caf, date: '2025-04-01', valeur: 4 }),
      )
      const fullSerie = (await resolveSeries({ indicateur, cibles: [dept] }))(dept)

      const firstPointOf = await resolveFirstPoints({ indicateur, cibles: [dept] })

      expect(summarize(fullSerie)).toEqual([
        { date: '2025-01-01', valeur: 1, type: 'derivee' },
        { date: '2025-02-01', valeur: 7, type: 'derivee' },
        { date: '2025-03-01', valeur: 9, type: 'derivee' },
        { date: '2025-04-01', valeur: 7, type: 'derivee' },
      ])
      expect(firstPointOf(dept)).toEqual(fullSerie[0])
    }),
  )

  it(
    'rend la seule valeur d’un individu qui n’en a qu’une',
    integrationTest(async () => {
      const indicateur = testIndicateurId()
      const dept = testDeptId()
      await fixtures.valeurAvancement({
        indicateur: { publicId: indicateur },
        individu: { publicId: dept, referentiel: { publicId: testReferentielId() } },
        date: '2025-01-01',
        valeur: 7,
      })

      const fullSerie = (await resolveSeries({ indicateur, cibles: [dept] }))(dept)

      const firstPointOf = await resolveFirstPoints({ indicateur, cibles: [dept] })

      expect(summarize(fullSerie)).toEqual([{ date: '2025-01-01', valeur: 7, type: 'saisie' }])
      expect(firstPointOf(dept)).toEqual(fullSerie[0])
    }),
  )

  it(
    'ne rend pas de premier point pour un individu sans valeur',
    integrationTest(async () => {
      const indicateur = testIndicateurId()
      const dept = testDeptId()
      const referentiel = { publicId: testReferentielId() }
      await fixtures.indicateurReferentiel({
        indicateur: { publicId: indicateur },
        referentiel,
        fonctionAgregation: 'NONE',
      })
      await fixtures.individu({ publicId: dept, referentiel })

      const firstPointOf = await resolveFirstPoints({ indicateur, cibles: [dept] })

      expect(firstPointOf(dept)).toBeNull()
    }),
  )

  it(
    'charge la première saisie de chaque cellule, et la plus récente de son bucket',
    integrationTest(async () => {
      const { indicateur, deptA, deptB } = await regionAuxSaisiesDecalees()
      const seul = testDeptId()
      const saisieDeSeul = { indicateur: { publicId: indicateur }, individu: { publicId: seul } }
      await fixtures.individu({ publicId: seul, referentiel: { publicId: testReferentielId() } })
      await fixtures.valeurAvancement(
        { ...saisieDeSeul, date: '2025-05-01', valeur: 5 },
        { ...saisieDeSeul, date: '2025-05-20', valeur: 6 },
        { ...saisieDeSeul, date: '2025-07-01', valeur: 7 },
      )
      const { id: indicateurId } = await db().indicateur.findUniqueOrThrow({
        where: { publicId: indicateur },
      })
      const individus = await loadIndividusByPublicId([deptA, deptB, seul])
      const publicIdById = new Map(individus.map((individu) => [individu.id, individu.publicId]))

      const rows = await db().$queryRawTyped(
        getPremieresValeursTronqueesForIndividus(
          indicateurId,
          individus.map((individu) => individu.id),
          'month',
          null,
        ),
      )

      const saisiesByIndividu = mapValues(
        groupBy(rows, (row) => publicIdById.get(row.individuId) ?? ''),
        (saisies) => saisies.map((row) => ({ bucket: row.bucket, dateOrigine: row.dateOrigine })),
      )
      expect(saisiesByIndividu).toEqual({
        [deptA]: [{ bucket: '2025-01-01', dateOrigine: '2025-01-01' }],
        [deptB]: [{ bucket: '2025-01-01', dateOrigine: '2025-01-01' }],
        [seul]: [{ bucket: '2025-05-01', dateOrigine: '2025-05-20' }],
      })
    }),
  )
})

describe.concurrent('keepLastPoints', () => {
  const serie = ['2026-01-01', '2026-02-01', '2026-03-01'].map((date): PointInterne => ({
    type: 'saisie',
    bucket: parseBucket(date),
    dateOrigine: parseBucket(date),
    valeur: new Decimal(1),
  }))

  it('rend les N derniers points', () => {
    expect(keepLastPoints({ serie, lastPointCount: 2 })).toEqual(serie.slice(1))
  })

  it('rend la série entière sans limite, ou quand on demande plus de points qu’elle n’en a', () => {
    expect(keepLastPoints({ serie, lastPointCount: null })).toEqual(serie)
    expect(keepLastPoints({ serie, lastPointCount: 5 })).toEqual(serie)
  })

  it('rend une série vide pour 0 point', () => {
    expect(keepLastPoints({ serie, lastPointCount: 0 })).toEqual([])
  })
})
