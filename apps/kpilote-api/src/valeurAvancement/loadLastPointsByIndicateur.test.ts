import { describe, expect, it, vi } from 'vitest'

import { db } from '@/framework/persistence/dbStore'
import {
  loadIndividusByPublicId,
  loadReadingsHierarchy,
} from '@/indicateur/loadIndicateurIndividuContext'
import { countIndicateurQueries } from '@/test/countIndicateurQueries'
import { fixtures } from '@/test/fixtures'
import { integrationTest } from '@/test/integrationTest'
import {
  testAxeId,
  testDeptIds,
  testIndicateurIds,
  testIndividuId,
  testModaliteId,
  testReferentielIds,
  testRegIds,
} from '@/test/randomIds'
import { loadLastPointsByIndicateur } from '@/valeurAvancement/loadLastPointsByIndicateur'
import { loadResolveSerieContext } from '@/valeurAvancement/loadResolveSerieContext'
import { type IndividuRef } from '@/valeurAvancement/resolveSerieNoeud'

const LAST_POINT_COUNT = 2

// Un pays, deux régions, deux départements par région.
const buildHierarchy = async () => {
  const [refNat, refReg, refDept] = testReferentielIds(3)
  const nat = testIndividuId()
  const [regA, regB] = testRegIds(2)
  const [deptA1, deptA2, deptB1, deptB2] = testDeptIds(4)
  const individu = (publicId: string, referentiel: string) => ({
    publicId,
    referentiel: { publicId: referentiel },
  })
  await fixtures.relation(
    { parent: individu(nat, refNat), child: individu(regA, refReg) },
    { parent: individu(nat, refNat), child: individu(regB, refReg) },
    { parent: individu(regA, refReg), child: individu(deptA1, refDept) },
    { parent: individu(regA, refReg), child: individu(deptA2, refDept) },
    { parent: individu(regB, refReg), child: individu(deptB1, refDept) },
    { parent: individu(regB, refReg), child: individu(deptB2, refDept) },
  )
  return {
    referentiels: { refNat, refReg, refDept },
    individus: { nat, regA, regB },
    depts: [deptA1, deptA2, deptB1, deptB2] as const,
  }
}

type Hierarchy = Awaited<ReturnType<typeof buildHierarchy>>

const linkIndicateur = async ({
  indicateur,
  fonctions,
}: {
  indicateur: string
  fonctions: ReadonlyArray<{ referentiel: string; fonctionAgregation: 'SUM' | 'AVG' | 'NONE' }>
}) => {
  for (const { referentiel, fonctionAgregation } of fonctions) {
    await fixtures.indicateurReferentiel({
      indicateur: { publicId: indicateur },
      referentiel: { publicId: referentiel },
      fonctionAgregation,
    })
  }
}

// Des saisies décalées d'un département à l'autre : chaque point agrégé reporte la
// dernière valeur connue des autres.
const saisirDepts = async ({
  indicateur,
  depts,
}: {
  indicateur: string
  depts: Hierarchy['depts']
}) => {
  for (const [index, dept] of depts.entries()) {
    await fixtures.valeurAvancement(
      {
        indicateur: { publicId: indicateur },
        individu: { publicId: dept },
        date: '2025-01-01',
        valeur: 10 + index,
      },
      {
        indicateur: { publicId: indicateur },
        individu: { publicId: dept },
        date: `2025-0${index + 2}-01`,
        valeur: 20 + index,
      },
    )
  }
}

// Quatre indicateurs qui ne parcourent pas l'arbre de la même façon : somme à chaque
// niveau, moyenne nationale qui ne descend pas sous les régions, axes, sans valeur.
const buildIndicateurs = async (hierarchy: Hierarchy) => {
  const { refNat, refReg, refDept } = hierarchy.referentiels
  const [sum, avgByReg, withAxe, empty] = testIndicateurIds(4)

  await linkIndicateur({
    indicateur: sum,
    fonctions: [
      { referentiel: refNat, fonctionAgregation: 'SUM' },
      { referentiel: refReg, fonctionAgregation: 'SUM' },
      { referentiel: refDept, fonctionAgregation: 'NONE' },
    ],
  })
  await saisirDepts({ indicateur: sum, depts: hierarchy.depts })

  // Les régions ne sont pas liées : elles se lisent comme des saisies.
  await linkIndicateur({
    indicateur: avgByReg,
    fonctions: [
      { referentiel: refNat, fonctionAgregation: 'AVG' },
      { referentiel: refDept, fonctionAgregation: 'NONE' },
    ],
  })
  await fixtures.valeurAvancement(
    {
      indicateur: { publicId: avgByReg },
      individu: { publicId: hierarchy.individus.regA },
      date: '2025-01-01',
      valeur: 4,
    },
    {
      indicateur: { publicId: avgByReg },
      individu: { publicId: hierarchy.individus.regB },
      date: '2025-02-01',
      valeur: 8,
    },
  )

  await linkIndicateur({
    indicateur: withAxe,
    fonctions: [
      { referentiel: refNat, fonctionAgregation: 'SUM' },
      { referentiel: refReg, fonctionAgregation: 'SUM' },
      { referentiel: refDept, fonctionAgregation: 'NONE' },
    ],
  })
  const axe = { publicId: testAxeId() }
  const [nord, sud] = [testModaliteId(), testModaliteId()]
  await fixtures.modalite(
    { publicId: nord, nom: 'Nord', niveau: { axe } },
    { publicId: sud, nom: 'Sud', niveau: { axe } },
  )
  await fixtures.indicateurAxe({ indicateur: { publicId: withAxe }, axe, fonction: 'SUM' })
  for (const [index, dept] of hierarchy.depts.entries()) {
    await fixtures.valeurAvancement({
      indicateur: { publicId: withAxe },
      individu: { publicId: dept },
      date: `2025-0${index + 1}-01`,
      valeur: index + 1,
      combinaison: { modalites: [{ publicId: index % 2 === 0 ? nord : sud }] },
    })
  }

  await linkIndicateur({
    indicateur: empty,
    fonctions: [
      { referentiel: refNat, fonctionAgregation: 'SUM' },
      { referentiel: refReg, fonctionAgregation: 'SUM' },
      { referentiel: refDept, fonctionAgregation: 'NONE' },
    ],
  })

  return [sum, avgByReg, withAxe, empty] as const
}

const internalIdOf = async (publicId: string): Promise<string> =>
  (await db().indicateur.findUniqueOrThrow({ where: { publicId } })).id

const individuOf = async (publicId: string): Promise<IndividuRef> => {
  const [individu] = await loadIndividusByPublicId([publicId])
  if (!individu) throw new Error(`Individu inconnu : ${publicId}`)
  return individu
}

// La lecture d'un indicateur seul, qui fait référence.
const lastPointsOf = async ({
  indicateurId,
  individu,
}: {
  indicateurId: string
  individu: IndividuRef
}) => {
  const { serieOf } = await loadResolveSerieContext({
    indicateurId,
    individusCibles: [individu],
    dateTrunc: 'month',
    lastPointCount: LAST_POINT_COUNT,
  })
  return serieOf(individu)
}

describe.concurrent('loadLastPointsByIndicateur', () => {
  it(
    'rend pour chaque indicateur les mêmes points que sa lecture seule',
    integrationTest(async () => {
      const hierarchy = await buildHierarchy()
      const indicateurs = await buildIndicateurs(hierarchy)
      const nat = await individuOf(hierarchy.individus.nat)
      const readings = await Promise.all(
        indicateurs.map(async (publicId) => ({
          indicateurId: await internalIdOf(publicId),
          individu: nat,
        })),
      )

      const pointsByIndicateur = await loadLastPointsByIndicateur({
        readings,
        hierarchy: await loadReadingsHierarchy(readings),
        dateTrunc: 'month',
        lastPointCount: LAST_POINT_COUNT,
      })

      for (const reading of readings) {
        expect(pointsByIndicateur.get(reading.indicateurId)).toEqual(await lastPointsOf(reading))
      }
    }),
  )

  it(
    'lit chaque indicateur sur son propre individu',
    integrationTest(async () => {
      const hierarchy = await buildHierarchy()
      const [sum, avgByReg] = await buildIndicateurs(hierarchy)
      const readings = [
        {
          indicateurId: await internalIdOf(sum),
          individu: await individuOf(hierarchy.individus.regA),
        },
        {
          indicateurId: await internalIdOf(avgByReg),
          individu: await individuOf(hierarchy.individus.nat),
        },
      ]

      const pointsByIndicateur = await loadLastPointsByIndicateur({
        readings,
        hierarchy: await loadReadingsHierarchy(readings),
        dateTrunc: 'month',
        lastPointCount: LAST_POINT_COUNT,
      })

      for (const reading of readings) {
        expect(pointsByIndicateur.get(reading.indicateurId)).toEqual(await lastPointsOf(reading))
      }
    }),
  )

  it(
    'lit une fratrie en une seule requête pour tous les indicateurs qui la parcourent',
    integrationTest(async () => {
      const hierarchy = await buildHierarchy()
      const { refNat, refReg, refDept } = hierarchy.referentiels
      const publicIds = testIndicateurIds(5)
      for (const indicateur of publicIds) {
        await linkIndicateur({
          indicateur,
          fonctions: [
            { referentiel: refNat, fonctionAgregation: 'SUM' },
            { referentiel: refReg, fonctionAgregation: 'SUM' },
            { referentiel: refDept, fonctionAgregation: 'NONE' },
          ],
        })
        await saisirDepts({ indicateur, depts: hierarchy.depts })
      }
      const nat = await individuOf(hierarchy.individus.nat)
      const readings = await Promise.all(
        publicIds.map(async (publicId) => ({
          indicateurId: await internalIdOf(publicId),
          individu: nat,
        })),
      )
      const queryRawTyped = vi.spyOn(db(), '$queryRawTyped')

      await loadLastPointsByIndicateur({
        readings,
        hierarchy: await loadReadingsHierarchy(readings),
        dateTrunc: 'month',
        lastPointCount: LAST_POINT_COUNT,
      })

      // Les départements de chaque région, puis le pays (sans saisie à lire) : deux
      // requêtes de saisies, quel que soit le nombre d'indicateurs.
      expect(
        countIndicateurQueries({
          calls: queryRawTyped.mock.calls,
          indicateurIds: readings.map((reading) => reading.indicateurId),
        }),
      ).toBe(2)
    }),
  )

  it(
    'rend une Map vide sans lecture',
    integrationTest(async () => {
      expect(
        await loadLastPointsByIndicateur({
          readings: [],
          hierarchy: await loadReadingsHierarchy([]),
          dateTrunc: 'month',
          lastPointCount: 2,
        }),
      ).toEqual(new Map())
    }),
  )

  it(
    'refuse un indicateur lu deux fois',
    integrationTest(async () => {
      const hierarchy = await buildHierarchy()
      const [sum] = await buildIndicateurs(hierarchy)
      const indicateurId = await internalIdOf(sum)
      const readings = [
        { indicateurId, individu: await individuOf(hierarchy.individus.regA) },
        { indicateurId, individu: await individuOf(hierarchy.individus.regB) },
      ]

      await expect(
        loadLastPointsByIndicateur({
          readings,
          hierarchy: await loadReadingsHierarchy(readings),
          dateTrunc: 'month',
          lastPointCount: LAST_POINT_COUNT,
        }),
      ).rejects.toThrow()
    }),
  )
})
