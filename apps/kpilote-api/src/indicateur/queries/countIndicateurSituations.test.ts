import { describe, expect, it } from 'vitest'

import { IndicateurPermissionAction } from '@/generated/prisma/enums'
import { countIndicateurSituations } from '@/indicateur/queries/countIndicateurSituations'
import { fixtures } from '@/test/fixtures'
import { integrationTest } from '@/test/integrationTest'
import { testDeptId, testIndicateurIds, testReferentielId } from '@/test/randomIds'
import { runAsPrincipal } from '@/test/runAsPrincipal'

const ZERO_CONFIANCES = {
  OBJECTIF_COMPROMIS: 0,
  APPUIS_NECESSAIRE: 0,
  OBJECTIF_ATTEIGNABLE: 0,
  OBJECTIF_SECURISE: 0,
  NON_RENSEIGNE: 0,
}

const ZERO_ALERTES = { EVOLUTION_DEFAVORABLE: 0, CIBLE_MANQUANTE: 0 }

const linkIndicateur = ({
  indicateurId,
  referentielId,
}: {
  indicateurId: string
  referentielId: string
}) =>
  fixtures.indicateurReferentiel({
    indicateur: { publicId: indicateurId },
    referentiel: { publicId: referentielId },
  })

const apiKeyReading = (indicateurIds: ReadonlyArray<string>) =>
  fixtures.apiKey({
    permissions: indicateurIds.map((publicId) => ({
      indicateur: { publicId },
      action: IndicateurPermissionAction.READ,
    })),
  })

// Un indicateur lisible sur un individu, avec ses valeurs mensuelles dans l'ordre.
const countEvolution = async ({
  sensSouhaite,
  valeurs,
}: {
  sensSouhaite: 'HAUSSE' | 'BAISSE'
  valeurs: ReadonlyArray<number>
}) => {
  const [indicateurId] = testIndicateurIds(1)
  const referentielId = testReferentielId()
  const individuId = testDeptId()
  await fixtures.indicateur({ publicId: indicateurId, sensSouhaite })
  await fixtures.individu({ publicId: individuId, referentiel: { publicId: referentielId } })
  await linkIndicateur({ indicateurId, referentielId })
  for (const [index, valeur] of valeurs.entries()) {
    await fixtures.valeurAvancement({
      indicateur: { publicId: indicateurId },
      individu: { publicId: individuId },
      date: `2026-0${index + 1}-01`,
      valeur,
    })
  }
  const apiKey = await apiKeyReading([indicateurId])
  const result = await runAsPrincipal(apiKey.id, () =>
    countIndicateurSituations({ query: { acces: 'attribue' } }),
  )
  return result._unsafeUnwrap().alertes.EVOLUTION_DEFAVORABLE
}

describe.concurrent('countIndicateurSituations : évolutions défavorables', () => {
  it(
    'compte un indicateur à la hausse qui passe de 10 à 8',
    integrationTest(async () => {
      expect(await countEvolution({ sensSouhaite: 'HAUSSE', valeurs: [10, 8] })).toBe(1)
    }),
  )

  it(
    'compte un indicateur à la baisse qui passe de 8 à 10',
    integrationTest(async () => {
      expect(await countEvolution({ sensSouhaite: 'BAISSE', valeurs: [8, 10] })).toBe(1)
    }),
  )

  it(
    'ne compte pas une évolution favorable',
    integrationTest(async () => {
      expect(await countEvolution({ sensSouhaite: 'HAUSSE', valeurs: [8, 10] })).toBe(0)
    }),
  )

  it(
    'ne compte pas une évolution stable',
    integrationTest(async () => {
      expect(await countEvolution({ sensSouhaite: 'HAUSSE', valeurs: [10, 10] })).toBe(0)
    }),
  )

  it(
    "ne compte pas un écart qui s'affiche « 0 »",
    integrationTest(async () => {
      expect(await countEvolution({ sensSouhaite: 'BAISSE', valeurs: [8.0001, 8.0002] })).toBe(0)
    }),
  )

  it(
    'ne compte pas un indicateur sans valeur précédente',
    integrationTest(async () => {
      expect(await countEvolution({ sensSouhaite: 'HAUSSE', valeurs: [10] })).toBe(0)
    }),
  )

  it(
    'ne compte pas un indicateur sans valeur',
    integrationTest(async () => {
      expect(await countEvolution({ sensSouhaite: 'HAUSSE', valeurs: [] })).toBe(0)
    }),
  )
})

// Un indicateur lisible, avec ou sans cible attendue, une valeur éventuelle et un
// objectif éventuel (échéance lointaine : il reste applicable à la date du jour).
const countCibleManquante = async ({
  cibleAttendue,
  valeurCible,
  avecValeur = true,
}: {
  cibleAttendue: boolean
  valeurCible: number | null
  avecValeur?: boolean
}) => {
  const [indicateurId] = testIndicateurIds(1)
  const referentielId = testReferentielId()
  const individuId = testDeptId()
  await fixtures.indicateur({ publicId: indicateurId, cibleAttendue })
  await fixtures.individu({ publicId: individuId, referentiel: { publicId: referentielId } })
  await linkIndicateur({ indicateurId, referentielId })
  const cellule = { indicateur: { publicId: indicateurId }, individu: { publicId: individuId } }
  if (avecValeur) {
    await fixtures.valeurAvancement({ ...cellule, date: '2026-01-01', valeur: 10 })
  }
  if (valeurCible !== null) {
    await fixtures.objectifIndicateurIndividu({ ...cellule, dateCible: '2099-12-01', valeurCible })
  }
  const apiKey = await apiKeyReading([indicateurId])
  const result = await runAsPrincipal(apiKey.id, () =>
    countIndicateurSituations({ query: { acces: 'attribue' } }),
  )
  return result._unsafeUnwrap().alertes.CIBLE_MANQUANTE
}

describe.concurrent('countIndicateurSituations : cibles à renseigner', () => {
  it(
    'compte un indicateur qui attend une cible et n’en a aucune',
    integrationTest(async () => {
      expect(await countCibleManquante({ cibleAttendue: true, valeurCible: null })).toBe(1)
    }),
  )

  it(
    'ne compte pas une cible égale à zéro',
    integrationTest(async () => {
      expect(await countCibleManquante({ cibleAttendue: true, valeurCible: 0 })).toBe(0)
    }),
  )

  it(
    'ne compte pas un indicateur qui n’attend pas de cible',
    integrationTest(async () => {
      expect(await countCibleManquante({ cibleAttendue: false, valeurCible: null })).toBe(0)
    }),
  )

  it(
    'ne compte pas une cible renseignée sur un individu sans valeur',
    integrationTest(async () => {
      expect(
        await countCibleManquante({ cibleAttendue: true, valeurCible: 50, avecValeur: false }),
      ).toBe(0)
    }),
  )
})

// Indicateurs sans cible attendue : ces cas ne regardent que la confiance.
describe.concurrent('countIndicateurSituations', () => {
  it(
    'compte les indicateurs attribués par dernier indice de confiance, zéro compris',
    integrationTest(async () => {
      const [compromis, sansNiveau] = testIndicateurIds(2)
      const referentielId = testReferentielId()
      const individuId = testDeptId()
      await fixtures.indicateur(
        { publicId: compromis, cibleAttendue: false },
        { publicId: sansNiveau, cibleAttendue: false },
      )
      await fixtures.individu({ publicId: individuId, referentiel: { publicId: referentielId } })
      await linkIndicateur({ indicateurId: compromis, referentielId })
      await linkIndicateur({ indicateurId: sansNiveau, referentielId })
      const apiKey = await apiKeyReading([compromis, sansNiveau])
      await fixtures.niveauConfiance({
        indicateur: { publicId: compromis },
        individu: { publicId: individuId },
        createdBy: apiKey.id,
        indice: 'OBJECTIF_COMPROMIS',
      })

      const result = await runAsPrincipal(apiKey.id, () =>
        countIndicateurSituations({ query: { acces: 'attribue' } }),
      )

      expect(result._unsafeUnwrap()).toEqual({
        total: 2,
        confiances: { ...ZERO_CONFIANCES, OBJECTIF_COMPROMIS: 1, NON_RENSEIGNE: 1 },
        alertes: ZERO_ALERTES,
      })
    }),
  )

  it(
    "lit le niveau sur l'individu sélectionné",
    integrationTest(async () => {
      const [indicateurId] = testIndicateurIds(1)
      const referentielId = testReferentielId()
      const [deptA, deptB] = [testDeptId(), testDeptId()]
      await fixtures.indicateur({ publicId: indicateurId, cibleAttendue: false })
      await fixtures.individu(
        { publicId: deptA, referentiel: { publicId: referentielId } },
        { publicId: deptB, referentiel: { publicId: referentielId } },
      )
      await linkIndicateur({ indicateurId, referentielId })
      const apiKey = await apiKeyReading([indicateurId])
      await fixtures.niveauConfiance({
        indicateur: { publicId: indicateurId },
        individu: { publicId: deptA },
        createdBy: apiKey.id,
        indice: 'OBJECTIF_COMPROMIS',
      })

      const result = await runAsPrincipal(apiKey.id, () =>
        countIndicateurSituations({ query: { acces: 'attribue', individus: [deptB] } }),
      )

      expect(result._unsafeUnwrap()).toEqual({
        total: 1,
        confiances: { ...ZERO_CONFIANCES, NON_RENSEIGNE: 1 },
        alertes: ZERO_ALERTES,
      })
    }),
  )

  it(
    "ne compte pas un indicateur qu'aucun individu sélectionné ne concerne",
    integrationTest(async () => {
      const [lisible, horsPerimetre] = testIndicateurIds(2)
      const [referentielLu, autreReferentiel] = [testReferentielId(), testReferentielId()]
      const individuId = testDeptId()
      await fixtures.indicateur(
        { publicId: lisible, cibleAttendue: false },
        { publicId: horsPerimetre, cibleAttendue: false },
      )
      await fixtures.individu({ publicId: individuId, referentiel: { publicId: referentielLu } })
      await linkIndicateur({ indicateurId: lisible, referentielId: referentielLu })
      await linkIndicateur({ indicateurId: horsPerimetre, referentielId: autreReferentiel })
      const apiKey = await apiKeyReading([lisible, horsPerimetre])

      const result = await runAsPrincipal(apiKey.id, () =>
        countIndicateurSituations({ query: { acces: 'attribue', individus: [individuId] } }),
      )

      expect(result._unsafeUnwrap()).toEqual({
        total: 1,
        confiances: { ...ZERO_CONFIANCES, NON_RENSEIGNE: 1 },
        alertes: ZERO_ALERTES,
      })
    }),
  )

  it(
    'renvoie des compteurs à zéro quand la sélection ne concerne aucun indicateur',
    integrationTest(async () => {
      const [indicateurId] = testIndicateurIds(1)
      const individuId = testDeptId()
      await fixtures.indicateur({ publicId: indicateurId, cibleAttendue: false })
      await linkIndicateur({ indicateurId, referentielId: testReferentielId() })
      await fixtures.individu({
        publicId: individuId,
        referentiel: { publicId: testReferentielId() },
      })
      const apiKey = await apiKeyReading([indicateurId])

      const result = await runAsPrincipal(apiKey.id, () =>
        countIndicateurSituations({ query: { acces: 'attribue', individus: [individuId] } }),
      )

      expect(result._unsafeUnwrap()).toEqual({
        total: 0,
        confiances: ZERO_CONFIANCES,
        alertes: ZERO_ALERTES,
      })
    }),
  )

  it(
    'ne compte pas un indicateur public non attribué',
    integrationTest(async () => {
      const [attribue, publicNonAttribue] = testIndicateurIds(2)
      const referentielId = testReferentielId()
      await fixtures.indicateur(
        { publicId: attribue },
        { publicId: publicNonAttribue, visibilite: 'PUBLIC' },
      )
      await fixtures.individu({ publicId: testDeptId(), referentiel: { publicId: referentielId } })
      await linkIndicateur({ indicateurId: attribue, referentielId })
      await linkIndicateur({ indicateurId: publicNonAttribue, referentielId })
      const apiKey = await apiKeyReading([attribue])

      const result = await runAsPrincipal(apiKey.id, () =>
        countIndicateurSituations({ query: { acces: 'attribue' } }),
      )

      expect(result._unsafeUnwrap().total).toBe(1)
    }),
  )
})
