import { uuidv7 } from 'uuidv7'
import { describe, expect, it, vi } from 'vitest'

import { db } from '@/framework/persistence/dbStore'
import {
  loadIndividusByPublicId,
  loadReadingsHierarchy,
} from '@/indicateur/loadIndicateurIndividuContext'
import {
  loadResolveObjectifContext,
  MAX_INDICATEURS_PER_OBJECTIFS_QUERY,
  resolveObjectifsByIndicateur,
} from '@/objectifIndicateurIndividu/loadResolveObjectifContext'
import { resolveObjectifIndividu } from '@/objectifIndicateurIndividu/resolveObjectifIndividu'
import { countIndicateurQueries } from '@/test/countIndicateurQueries'
import { fixtures } from '@/test/fixtures'
import { integrationTest } from '@/test/integrationTest'
import { testIndicateurIds, testIndividuId, testReferentielIds, testRegIds } from '@/test/randomIds'
import { type IndividuRef } from '@/valeurAvancement/resolveSerieNoeud'

const individuOf = async (publicId: string): Promise<IndividuRef> => {
  const [individu] = await loadIndividusByPublicId([publicId])
  if (!individu) throw new Error(`Individu inconnu : ${publicId}`)
  return individu
}

const internalIdOf = async (publicId: string): Promise<string> =>
  (await db().indicateur.findUniqueOrThrow({ where: { publicId } })).id

// La lecture d'un indicateur seul, qui fait référence.
const objectifsOf = async ({
  indicateurId,
  individu,
}: {
  indicateurId: string
  individu: IndividuRef
}) => {
  const { ctx } = await loadResolveObjectifContext({
    indicateurId,
    individusCibles: [individu],
    dateTrunc: 'month',
  })
  return resolveObjectifIndividu({ individuId: individu.id, ctx, cache: new Map() })
}

describe.concurrent('resolveObjectifsByIndicateur', () => {
  it(
    'rend pour chaque indicateur les objectifs de sa lecture seule',
    integrationTest(async () => {
      const [refNat, refReg] = testReferentielIds(2)
      const nat = testIndividuId()
      const [regA, regB] = testRegIds(2)
      await fixtures.relation(
        {
          parent: { publicId: nat, referentiel: { publicId: refNat } },
          child: { publicId: regA, referentiel: { publicId: refReg } },
        },
        {
          parent: { publicId: nat, referentiel: { publicId: refNat } },
          child: { publicId: regB, referentiel: { publicId: refReg } },
        },
      )
      const [aggregated, direct, empty] = testIndicateurIds(3)
      for (const indicateur of [aggregated, direct, empty]) {
        await fixtures.indicateurReferentiel(
          {
            indicateur: { publicId: indicateur },
            referentiel: { publicId: refNat },
            fonctionAgregation: 'SUM',
          },
          {
            indicateur: { publicId: indicateur },
            referentiel: { publicId: refReg },
            fonctionAgregation: 'NONE',
          },
        )
      }
      await fixtures.objectifIndicateurIndividu(
        {
          indicateur: { publicId: aggregated },
          individu: { publicId: regA },
          dateCible: '2026-01-01',
          valeurCible: 10,
        },
        {
          indicateur: { publicId: aggregated },
          individu: { publicId: regB },
          dateCible: '2026-01-01',
          valeurCible: 5,
        },
        {
          indicateur: { publicId: direct },
          individu: { publicId: nat },
          dateCible: '2026-06-01',
          valeurCible: 42,
        },
      )
      const individu = await individuOf(nat)
      const readings = await Promise.all(
        [aggregated, direct, empty].map(async (publicId) => ({
          indicateurId: await internalIdOf(publicId),
          individu,
        })),
      )

      const objectifsByIndicateur = await resolveObjectifsByIndicateur({
        readings,
        hierarchy: await loadReadingsHierarchy(readings),
        dateTrunc: 'month',
      })

      for (const reading of readings) {
        expect(objectifsByIndicateur.get(reading.indicateurId)).toEqual(await objectifsOf(reading))
      }
      expect(objectifsByIndicateur.get(readings[0]!.indicateurId)?.size).toBe(1)
      expect(objectifsByIndicateur.get(readings[2]!.indicateurId)?.size).toBe(0)
    }),
  )

  it(
    'lit les objectifs des indicateurs d’un même individu par paquets bornés',
    integrationTest(async () => {
      const individu = await individuOf(
        (await fixtures.individu({ publicId: testIndividuId() })).publicId,
      )
      const readings = Array.from({ length: MAX_INDICATEURS_PER_OBJECTIFS_QUERY + 1 }, () => ({
        indicateurId: uuidv7(),
        individu,
      }))
      const hierarchy = await loadReadingsHierarchy(readings)
      const queryRawTyped = vi.spyOn(db(), '$queryRawTyped')

      await resolveObjectifsByIndicateur({ readings, hierarchy, dateTrunc: 'month' })

      expect(
        countIndicateurQueries({
          calls: queryRawTyped.mock.calls,
          indicateurIds: readings.map((reading) => reading.indicateurId),
        }),
      ).toBe(2)
    }),
  )

  it(
    'refuse un indicateur lu deux fois',
    integrationTest(async () => {
      const individu = await individuOf(
        (await fixtures.individu({ publicId: testIndividuId() })).publicId,
      )
      const indicateurId = uuidv7()
      const readings = [
        { indicateurId, individu },
        { indicateurId, individu },
      ]

      await expect(
        resolveObjectifsByIndicateur({
          readings,
          hierarchy: await loadReadingsHierarchy(readings),
          dateTrunc: 'month',
        }),
      ).rejects.toThrow()
    }),
  )
})
