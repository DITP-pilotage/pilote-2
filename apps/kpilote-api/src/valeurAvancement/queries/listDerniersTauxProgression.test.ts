import { describe, expect, it } from 'vitest'

import { Temporal } from '@js-temporal/polyfill'
import { fixtures } from '@/test/fixtures'
import { integrationTest } from '@/test/integrationTest'
import {
  testDeptId,
  testIndicateurId,
  testIndividuId,
  testReferentielId,
  testReferentielIds,
  testRegId,
} from '@/test/randomIds'
import { runAsPrincipal } from '@/test/runAsPrincipal'
import { listDerniersTauxProgression } from '@/valeurAvancement/queries/listDerniersTauxProgression'

// La date du jour ne compte que pour un individu sans valeur.
const TODAY = Temporal.PlainDate.from('2026-06-15')

describe.concurrent('listDerniersTauxProgression', () => {
  it(
    "calcule le taux sur l'individu sélectionné de ses référentiels",
    integrationTest(async () => {
      const indId = testIndicateurId()
      const deptId = testDeptId()
      const refDept = testReferentielId()
      await fixtures.indicateur({ publicId: indId, nom: 'T', visibilite: 'PUBLIC' })
      await fixtures.indicateurReferentiel({
        indicateur: { publicId: indId },
        referentiel: { publicId: refDept, nom: 'Dép.' },
      })
      await fixtures.valeurAvancement({
        indicateur: { publicId: indId },
        individu: { publicId: deptId, referentiel: { publicId: refDept } },
        date: '2026-01-01',
        valeur: 30,
      })
      await fixtures.objectifIndicateurIndividu({
        indicateur: { publicId: indId },
        individu: { publicId: deptId },
        dateCible: '2026-12-01',
        valeurCible: 60,
      })
      const apiKey = await fixtures.apiKey()

      const result = await runAsPrincipal(apiKey.id, () =>
        listDerniersTauxProgression({
          query: { indicateurs: [indId], individus: [deptId] },
          today: TODAY,
        }),
      )

      expect(result._unsafeUnwrap()).toEqual({
        items: [
          {
            indicateur: indId,
            individu: deptId,
            tauxProgression: 50,
            valeurCible: 60,
            dateCible: '2026-12-01',
            valeurInitiale: null,
            dateValeurInitiale: null,
          },
        ],
      })
    }),
  )

  it(
    "calcule le taux sur l'individu racine sans sélection",
    integrationTest(async () => {
      const indId = testIndicateurId()
      const franceId = testIndividuId()
      const bretagneId = testRegId()
      const [refNat, refReg] = testReferentielIds(2)
      await fixtures.indicateur({ publicId: indId, nom: 'T', visibilite: 'PUBLIC' })
      await fixtures.indicateurReferentiel(
        { indicateur: { publicId: indId }, referentiel: { publicId: refReg, nom: 'Rég.' } },
        // Sans agrégation, France se lit sur sa propre saisie et son propre objectif.
        {
          indicateur: { publicId: indId },
          referentiel: { publicId: refNat, nom: 'Nat.' },
          fonctionAgregation: 'NONE',
        },
      )
      await fixtures.relation({
        parent: { publicId: franceId, nom: 'France', referentiel: { publicId: refNat } },
        child: { publicId: bretagneId, nom: 'Bretagne', referentiel: { publicId: refReg } },
      })
      await fixtures.valeurAvancement({
        indicateur: { publicId: indId },
        individu: { publicId: franceId },
        date: '2026-01-01',
        valeur: 40,
      })
      await fixtures.objectifIndicateurIndividu({
        indicateur: { publicId: indId },
        individu: { publicId: franceId },
        dateCible: '2026-12-01',
        valeurCible: 80,
      })
      const apiKey = await fixtures.apiKey()

      const result = await runAsPrincipal(apiKey.id, () =>
        listDerniersTauxProgression({ query: { indicateurs: [indId] }, today: TODAY }),
      )

      expect(result._unsafeUnwrap()).toEqual({
        items: [
          {
            indicateur: indId,
            individu: franceId,
            tauxProgression: 50,
            valeurCible: 80,
            dateCible: '2026-12-01',
            valeurInitiale: null,
            dateValeurInitiale: null,
          },
        ],
      })
    }),
  )

  // Un indicateur à la baisse lu sur un département, avec une cible à 0.
  const indicateurBaisse = async (valeurs: ReadonlyArray<{ date: string; valeur: number }>) => {
    const indId = testIndicateurId()
    const deptId = testDeptId()
    const refDept = testReferentielId()
    await fixtures.indicateur({
      publicId: indId,
      nom: 'T',
      visibilite: 'PUBLIC',
      sensSouhaite: 'BAISSE',
    })
    await fixtures.indicateurReferentiel({
      indicateur: { publicId: indId },
      referentiel: { publicId: refDept, nom: 'Dép.' },
    })
    await fixtures.individu({ publicId: deptId, referentiel: { publicId: refDept } })
    for (const { date, valeur } of valeurs) {
      await fixtures.valeurAvancement({
        indicateur: { publicId: indId },
        individu: { publicId: deptId },
        date,
        valeur,
      })
    }
    await fixtures.objectifIndicateurIndividu({
      indicateur: { publicId: indId },
      individu: { publicId: deptId },
      dateCible: '2026-12-01',
      valeurCible: 0,
    })
    const apiKey = await fixtures.apiKey()
    const list = () =>
      runAsPrincipal(apiKey.id, () =>
        listDerniersTauxProgression({
          query: { indicateurs: [indId], individus: [deptId] },
          today: TODAY,
        }),
      )
    return { indId, deptId, list }
  }

  it(
    'calcule le dernier taux d’un indicateur à la baisse depuis sa première valeur',
    integrationTest(async () => {
      const { indId, deptId, list } = await indicateurBaisse([
        { date: '2026-01-01', valeur: 100 },
        { date: '2026-03-01', valeur: 90 },
        { date: '2026-06-01', valeur: 60 },
      ])

      const result = await list()

      expect(result._unsafeUnwrap()).toEqual({
        items: [
          {
            indicateur: indId,
            individu: deptId,
            tauxProgression: 40,
            valeurCible: 0,
            dateCible: '2026-12-01',
            valeurInitiale: 100,
            dateValeurInitiale: '2026-01-01',
          },
        ],
      })
    }),
  )

  it(
    'prend pour référence une valeur antérieure saisie après coup',
    integrationTest(async () => {
      const { indId, deptId, list } = await indicateurBaisse([
        { date: '2026-01-01', valeur: 100 },
        { date: '2026-06-01', valeur: 60 },
      ])
      await fixtures.valeurAvancement({
        indicateur: { publicId: indId },
        individu: { publicId: deptId },
        date: '2025-12-01',
        valeur: 120,
      })

      const result = await list()

      expect(result._unsafeUnwrap().items).toMatchObject([
        { tauxProgression: 50, valeurInitiale: 120, dateValeurInitiale: '2025-12-01' },
      ])
    }),
  )

  it(
    'rend un taux de 0 % pour un indicateur à la baisse qui n’a qu’une valeur',
    integrationTest(async () => {
      const { list } = await indicateurBaisse([{ date: '2026-01-01', valeur: 100 }])

      const result = await list()

      expect(result._unsafeUnwrap().items).toMatchObject([
        { tauxProgression: 0, valeurInitiale: 100, dateValeurInitiale: '2026-01-01' },
      ])
    }),
  )

  // Un indicateur lu sur un département qui a des objectifs et aucune valeur.
  const indicateurSansValeur = async ({
    sensSouhaite = 'HAUSSE',
    objectifs,
  }: {
    sensSouhaite?: 'HAUSSE' | 'BAISSE'
    objectifs: ReadonlyArray<{ dateCible: string; valeurCible: number }>
  }) => {
    const indId = testIndicateurId()
    const deptId = testDeptId()
    const refDept = testReferentielId()
    await fixtures.indicateur({ publicId: indId, nom: 'T', visibilite: 'PUBLIC', sensSouhaite })
    await fixtures.indicateurReferentiel({
      indicateur: { publicId: indId },
      referentiel: { publicId: refDept, nom: 'Dép.' },
    })
    await fixtures.individu({ publicId: deptId, referentiel: { publicId: refDept } })
    for (const { dateCible, valeurCible } of objectifs) {
      await fixtures.objectifIndicateurIndividu({
        indicateur: { publicId: indId },
        individu: { publicId: deptId },
        dateCible,
        valeurCible,
      })
    }
    const apiKey = await fixtures.apiKey()
    const list = (today: string) =>
      runAsPrincipal(apiKey.id, () =>
        listDerniersTauxProgression({
          query: { indicateurs: [indId], individus: [deptId] },
          today: Temporal.PlainDate.from(today),
        }),
      )
    return { indId, deptId, list }
  }

  it(
    "rend la cible d'un individu sans valeur, sans taux",
    integrationTest(async () => {
      const { indId, deptId, list } = await indicateurSansValeur({
        objectifs: [{ dateCible: '2026-12-01', valeurCible: 60 }],
      })

      const result = await list('2026-06-15')

      expect(result._unsafeUnwrap()).toEqual({
        items: [
          {
            indicateur: indId,
            individu: deptId,
            tauxProgression: null,
            valeurCible: 60,
            dateCible: '2026-12-01',
            valeurInitiale: null,
            dateValeurInitiale: null,
          },
        ],
      })
    }),
  )

  it(
    "retient, sans valeur, le premier objectif dont l'échéance n'est pas passée",
    integrationTest(async () => {
      const { list } = await indicateurSansValeur({
        objectifs: [
          { dateCible: '2025-12-01', valeurCible: 40 },
          { dateCible: '2026-06-30', valeurCible: 50 },
          { dateCible: '2027-12-01', valeurCible: 80 },
        ],
      })

      // L'échéance du 30 juin tombe dans le mois en cours : elle compte encore.
      const result = await list('2026-06-15')

      expect(result._unsafeUnwrap().items).toMatchObject([
        { tauxProgression: null, valeurCible: 50, dateCible: '2026-06-01' },
      ])
    }),
  )

  it(
    'retient, sans valeur, le dernier objectif quand toutes les échéances sont passées',
    integrationTest(async () => {
      const { list } = await indicateurSansValeur({
        objectifs: [
          { dateCible: '2025-06-01', valeurCible: 40 },
          { dateCible: '2025-12-01', valeurCible: 50 },
        ],
      })

      const result = await list('2026-06-15')

      expect(result._unsafeUnwrap().items).toMatchObject([
        { tauxProgression: null, valeurCible: 50, dateCible: '2025-12-01' },
      ])
    }),
  )

  it(
    "rend la cible d'un indicateur à la baisse sans valeur, sans valeur initiale",
    integrationTest(async () => {
      const { list } = await indicateurSansValeur({
        sensSouhaite: 'BAISSE',
        objectifs: [{ dateCible: '2026-12-01', valeurCible: 0 }],
      })

      const result = await list('2026-06-15')

      expect(result._unsafeUnwrap().items).toMatchObject([
        { tauxProgression: null, valeurCible: 0, valeurInitiale: null, dateValeurInitiale: null },
      ])
    }),
  )

  it(
    'omet un individu sans valeur ni objectif',
    integrationTest(async () => {
      const { list } = await indicateurSansValeur({ objectifs: [] })

      const result = await list('2026-06-15')

      expect(result._unsafeUnwrap()).toEqual({ items: [] })
    }),
  )
})
