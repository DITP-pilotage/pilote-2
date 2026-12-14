import { describe, expect, it } from 'vitest'

import { IndicateurPermissionAction } from '@/generated/prisma/enums'
import { countIndicateurSituations } from '@/indicateur/queries/countIndicateurSituations'
import { fixtures } from '@/test/fixtures'
import { integrationTest } from '@/test/integrationTest'
import {
  testDeptId,
  testDeptIds,
  testIndicateurIds,
  testReferentielId,
  testReferentielIds,
} from '@/test/randomIds'
import { runAsPrincipal } from '@/test/runAsPrincipal'

const ZERO_CONFIANCES = {
  OBJECTIF_COMPROMIS: 0,
  APPUIS_NECESSAIRE: 0,
  OBJECTIF_ATTEIGNABLE: 0,
  OBJECTIF_SECURISE: 0,
  NON_RENSEIGNE: 0,
}

const ZERO_ALERTES = { EVOLUTION_DEFAVORABLE: 0, CIBLE_MANQUANTE: 0 }
const NO_ALERTE_INDICATEURS = { EVOLUTION_DEFAVORABLE: [], CIBLE_MANQUANTE: [] }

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
const countEvolutionOf = async ({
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
  return { indicateurId, counts: result._unsafeUnwrap() }
}

const countEvolution = async (params: Parameters<typeof countEvolutionOf>[0]) =>
  (await countEvolutionOf(params)).counts.alertes.EVOLUTION_DEFAVORABLE

// Les cas limites de la règle (stable, favorable, écart écrit « 0 ») se testent sur
// isUnfavorableVariation, dans kpilote-shared : ici, seulement le câblage.
describe.concurrent('countIndicateurSituations : évolutions défavorables', () => {
  it(
    'compte un indicateur à la hausse qui passe de 10 à 8',
    integrationTest(async () => {
      expect(await countEvolution({ sensSouhaite: 'HAUSSE', valeurs: [10, 8] })).toBe(1)
    }),
  )

  it(
    'nomme les indicateurs dont l’évolution est défavorable',
    integrationTest(async () => {
      const { indicateurId, counts } = await countEvolutionOf({
        sensSouhaite: 'HAUSSE',
        valeurs: [10, 8],
      })
      expect(counts.alerteIndicateurs.EVOLUTION_DEFAVORABLE).toEqual([
        { id: indicateurId, nom: 'Indicateur de test' },
      ])
    }),
  )

  it(
    'compte un indicateur à la baisse qui passe de 8 à 10',
    integrationTest(async () => {
      expect(await countEvolution({ sensSouhaite: 'BAISSE', valeurs: [8, 10] })).toBe(1)
    }),
  )

  it(
    'ne compte pas un indicateur sans valeur précédente',
    integrationTest(async () => {
      expect(await countEvolution({ sensSouhaite: 'HAUSSE', valeurs: [10] })).toBe(0)
    }),
  )
})

// Un indicateur lisible, avec ou sans cible attendue, une valeur éventuelle et un
// objectif éventuel.
const countMissingCible = async ({
  cibleAttendue,
  valeurCible,
  withValeur = true,
  dateCible = '2099-12-01',
}: {
  cibleAttendue: boolean
  valeurCible: number | null
  withValeur?: boolean
  dateCible?: string
}) => {
  const [indicateurId] = testIndicateurIds(1)
  const referentielId = testReferentielId()
  const individuId = testDeptId()
  await fixtures.indicateur({ publicId: indicateurId, cibleAttendue })
  await fixtures.individu({ publicId: individuId, referentiel: { publicId: referentielId } })
  await linkIndicateur({ indicateurId, referentielId })
  const cellule = { indicateur: { publicId: indicateurId }, individu: { publicId: individuId } }
  if (withValeur) {
    await fixtures.valeurAvancement({ ...cellule, date: '2026-01-01', valeur: 10 })
  }
  if (valeurCible !== null) {
    await fixtures.objectifIndicateurIndividu({ ...cellule, dateCible, valeurCible })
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
      expect(await countMissingCible({ cibleAttendue: true, valeurCible: null })).toBe(1)
    }),
  )

  it(
    'ne compte pas une cible égale à zéro',
    integrationTest(async () => {
      expect(await countMissingCible({ cibleAttendue: true, valeurCible: 0 })).toBe(0)
    }),
  )

  it(
    'ne compte pas un indicateur qui n’attend pas de cible',
    integrationTest(async () => {
      expect(await countMissingCible({ cibleAttendue: false, valeurCible: null })).toBe(0)
    }),
  )

  it(
    'ne compte pas une cible dont l’échéance est passée',
    integrationTest(async () => {
      expect(
        await countMissingCible({ cibleAttendue: true, valeurCible: 50, dateCible: '2020-01-01' }),
      ).toBe(0)
    }),
  )

  it(
    'ne compte pas une cible renseignée sur un individu sans valeur',
    integrationTest(async () => {
      expect(
        await countMissingCible({ cibleAttendue: true, valeurCible: 50, withValeur: false }),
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
        scopeTotal: 2,
        confiances: { ...ZERO_CONFIANCES, OBJECTIF_COMPROMIS: 1, NON_RENSEIGNE: 1 },
        alertes: ZERO_ALERTES,
        alerteIndicateurs: NO_ALERTE_INDICATEURS,
      })
    }),
  )

  it(
    "lit le niveau sur l'individu sélectionné",
    integrationTest(async () => {
      const [indicateurId] = testIndicateurIds(1)
      const referentielId = testReferentielId()
      const [deptA, deptB] = testDeptIds(2)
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
        scopeTotal: 1,
        confiances: { ...ZERO_CONFIANCES, NON_RENSEIGNE: 1 },
        alertes: ZERO_ALERTES,
        alerteIndicateurs: NO_ALERTE_INDICATEURS,
      })
    }),
  )

  it(
    "ne compte pas un indicateur qu'aucun individu sélectionné ne concerne",
    integrationTest(async () => {
      const [lisible, horsPerimetre] = testIndicateurIds(2)
      const [referentielLu, autreReferentiel] = testReferentielIds(2)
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
        scopeTotal: 2,
        confiances: { ...ZERO_CONFIANCES, NON_RENSEIGNE: 1 },
        alertes: ZERO_ALERTES,
        alerteIndicateurs: NO_ALERTE_INDICATEURS,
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
        scopeTotal: 1,
        confiances: ZERO_CONFIANCES,
        alertes: ZERO_ALERTES,
        alerteIndicateurs: NO_ALERTE_INDICATEURS,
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
