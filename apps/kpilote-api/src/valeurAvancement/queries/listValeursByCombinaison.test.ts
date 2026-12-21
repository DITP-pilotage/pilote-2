import { describe, expect, it } from 'vitest'

import { NotFoundError } from '@/framework/errors/AppError'
import { IndicateurPermissionAction } from '@/generated/prisma/enums'
import { fixtures } from '@/test/fixtures'
import { integrationTest } from '@/test/integrationTest'
import {
  testAxeId,
  testDeptId,
  testIndicateurId,
  testIndicateurNumericId,
  testIndividuId,
  testModaliteId,
  testReferentielIds,
} from '@/test/randomIds'
import { runAsPrincipal } from '@/test/runAsPrincipal'
import { listValeursByCombinaison } from '@/valeurAvancement/queries/listValeursByCombinaison'

// Deux axes en somme : Opérateur (France Travail, CAF) puis Type de fraude (Fiscale > TVA,
// Sociale). La CAF n'a jamais de valeur en TVA.
const seedTwoAxes = async () => {
  const indicateur = { publicId: testIndicateurNumericId() }
  const individu = { publicId: testDeptId() }
  const operateur = { publicId: testAxeId() }
  const type = { publicId: testAxeId() }
  const [franceTravail, caf, fiscale, tva, sociale] = [
    testModaliteId(),
    testModaliteId(),
    testModaliteId(),
    testModaliteId(),
    testModaliteId(),
  ]
  await fixtures.modalite(
    { publicId: franceTravail, nom: 'France Travail', niveau: { axe: operateur } },
    { publicId: caf, nom: 'CAF', niveau: { axe: operateur } },
    { publicId: fiscale, nom: 'Fiscale', niveau: { axe: type, ordre: 1 } },
    { publicId: sociale, nom: 'Sociale', niveau: { axe: type, ordre: 1 } },
    {
      publicId: tva,
      nom: 'TVA',
      niveau: { axe: type, ordre: 2 },
      parent: { publicId: fiscale },
    },
  )
  await fixtures.indicateurAxe(
    { indicateur, axe: operateur, fonction: 'SUM', ordre: 1 },
    { indicateur, axe: type, fonction: 'SUM', ordre: 2 },
  )
  const saisie = ({
    modalites,
    date,
    valeur,
  }: {
    modalites: string[]
    date: string
    valeur: number
  }) =>
    fixtures.valeurAvancement({
      indicateur,
      individu,
      date,
      valeur,
      combinaison: { modalites: modalites.map((publicId) => ({ publicId })) },
    })
  await saisie({ modalites: [franceTravail, tva], date: '2025-01-01', valeur: 1 })
  await saisie({ modalites: [franceTravail, tva], date: '2025-03-01', valeur: 5 })
  await saisie({ modalites: [franceTravail, sociale], date: '2025-01-01', valeur: 4 })
  await saisie({ modalites: [caf, sociale], date: '2025-02-01', valeur: 2 })
  const apiKey = await fixtures.apiKey({
    permissions: [{ indicateur, action: IndicateurPermissionAction.READ }],
  })
  return {
    apiKeyId: apiKey.id,
    indicateurId: indicateur.publicId,
    individuId: individu.publicId,
    axeType: type.publicId,
    franceTravail,
    caf,
    fiscale,
    tva,
    sociale,
  }
}

describe.concurrent('listValeursByCombinaison', () => {
  it(
    'renvoie la série de chaque combinaison observée, « Tous » et parentes comprises',
    integrationTest(async () => {
      await fixtures.feature({ key: 'TABLEAU_VALEURS', etat: 'ACTIVE' })
      const context = await seedTwoAxes()

      const result = await runAsPrincipal(context.apiKeyId, () =>
        listValeursByCombinaison({
          indicateurPublicId: context.indicateurId,
          params: { individu: context.individuId },
        }),
      )

      const { items } = result._unsafeUnwrap()
      const byKey = Object.fromEntries(items.map((item) => [item.modalites.join(','), item]))
      // 3 × 4 combinaisons, moins CAF × TVA et CAF × Fiscale, jamais saisies.
      expect(items).toHaveLength(10)
      expect(byKey[[context.caf, context.tva].join(',')]).toBeUndefined()
      expect(byKey[[context.caf, context.fiscale].join(',')]).toBeUndefined()
      expect(byKey['']?.valeurs.map(({ date, valeur, type }) => ({ date, valeur, type }))).toEqual([
        { date: '2025-01-01', valeur: 5, type: 'derivee' },
        { date: '2025-02-01', valeur: 7, type: 'derivee' },
        { date: '2025-03-01', valeur: 11, type: 'derivee' },
      ])
      expect(
        byKey[[context.franceTravail, context.tva].join(',')]?.valeurs.map(
          ({ date, valeur, type }) => ({
            date,
            valeur,
            type,
          }),
        ),
      ).toEqual([
        { date: '2025-01-01', valeur: 1, type: 'saisie' },
        { date: '2025-03-01', valeur: 5, type: 'saisie' },
      ])
      expect(byKey[context.sociale]?.valeurs.map(({ valeur }) => valeur)).toEqual([4, 6])
    }),
  )

  it(
    'garde sans les lire les saisies sur un niveau que l’axe calcule',
    integrationTest(async () => {
      await fixtures.feature({ key: 'TABLEAU_VALEURS', etat: 'ACTIVE' })
      const context = await seedTwoAxes()
      const douane = await fixtures.modalite({
        nom: 'Douane',
        niveau: { axe: { publicId: context.axeType }, ordre: 1 },
      })
      const saisie = ({ modalites, valeur }: { modalites: string[]; valeur: number }) => ({
        indicateur: { publicId: context.indicateurId },
        individu: { publicId: context.individuId },
        date: '2025-01-01',
        valeur,
        combinaison: { modalites: modalites.map((publicId) => ({ publicId })) },
      })
      // « Tous », une modalité parente, et « Tous » les opérateurs sur une feuille.
      await fixtures.valeurAvancement(
        saisie({ modalites: [], valeur: 999 }),
        saisie({ modalites: [context.fiscale], valeur: 888 }),
        saisie({ modalites: [douane.publicId], valeur: 777 }),
      )

      const result = await runAsPrincipal(context.apiKeyId, () =>
        listValeursByCombinaison({
          indicateurPublicId: context.indicateurId,
          params: { individu: context.individuId },
        }),
      )

      const { items } = result._unsafeUnwrap()
      const byKey = Object.fromEntries(items.map((item) => [item.modalites.join(','), item]))
      expect(items).toHaveLength(10)
      // Douane n'est attendue nulle part : sa seule saisie n'est pas lue.
      expect(byKey['']?.valeurs).toMatchObject([
        { valeur: 5, type: 'derivee', couverture: { nbEnfantsAvecValeur: 2, nbEnfantsTotal: 2 } },
        { valeur: 7, type: 'derivee', couverture: { nbEnfantsAvecValeur: 2, nbEnfantsTotal: 2 } },
        { valeur: 11, type: 'derivee', couverture: { nbEnfantsAvecValeur: 2, nbEnfantsTotal: 2 } },
      ])
      expect(byKey[context.fiscale]?.valeurs.map(({ valeur }) => valeur)).toEqual([1, 5])
    }),
  )

  it(
    'lit chaque niveau d’un axe sans calcul tel qu’il est saisi, « Tous » compris',
    integrationTest(async () => {
      await fixtures.feature({ key: 'TABLEAU_VALEURS', etat: 'ACTIVE' })
      const indicateur = { publicId: testIndicateurNumericId() }
      const individu = { publicId: testDeptId() }
      const age = { publicId: testAxeId() }
      const [jeunes, j1015, j1520] = [testModaliteId(), testModaliteId(), testModaliteId()]
      await fixtures.modalite(
        { publicId: jeunes, nom: 'Jeunes', niveau: { axe: age, ordre: 1 } },
        {
          publicId: j1015,
          nom: '10-15 ans',
          niveau: { axe: age, ordre: 2 },
          parent: { publicId: jeunes },
        },
        {
          publicId: j1520,
          nom: '15-20 ans',
          niveau: { axe: age, ordre: 2 },
          parent: { publicId: jeunes },
        },
      )
      await fixtures.indicateurAxe({ indicateur, axe: age, fonction: 'NONE', ordre: 1 })
      const saisie = ({ modalites, valeur }: { modalites: string[]; valeur: number }) => ({
        indicateur,
        individu,
        date: '2025-01-01',
        valeur,
        combinaison: { modalites: modalites.map((publicId) => ({ publicId })) },
      })
      await fixtures.valeurAvancement(
        saisie({ modalites: [], valeur: 100 }),
        saisie({ modalites: [jeunes], valeur: 40 }),
        saisie({ modalites: [j1015], valeur: 10 }),
      )
      const apiKey = await fixtures.apiKey({
        permissions: [{ indicateur, action: IndicateurPermissionAction.READ }],
      })

      const result = await runAsPrincipal(apiKey.id, () =>
        listValeursByCombinaison({
          indicateurPublicId: indicateur.publicId,
          params: { individu: individu.publicId },
        }),
      )

      const valeurByKey = Object.fromEntries(
        result
          ._unsafeUnwrap()
          .items.map((item) => [
            item.modalites.join(','),
            item.valeurs.map(({ valeur, type }) => ({ valeur, type })),
          ]),
      )
      expect(valeurByKey).toEqual({
        '': [{ valeur: 100, type: 'saisie' }],
        [jeunes]: [{ valeur: 40, type: 'saisie' }],
        [j1015]: [{ valeur: 10, type: 'saisie' }],
      })
    }),
  )

  it(
    'agrège chaque combinaison d’un individu à travers deux niveaux d’individus enfants',
    integrationTest(async () => {
      await fixtures.feature({ key: 'TABLEAU_VALEURS', etat: 'ACTIVE' })
      const indicateur = { publicId: testIndicateurId() }
      const [refPays, refRegion, refDept] = testReferentielIds(3)
      const [pays, region, dept1, dept2] = [
        testIndividuId(),
        testIndividuId(),
        testIndividuId(),
        testIndividuId(),
      ]
      const axe = { publicId: testAxeId() }
      const [franceTravail, caf] = [testModaliteId(), testModaliteId()]
      await fixtures.indicateurReferentiel(
        { indicateur, referentiel: { publicId: refPays }, fonctionAgregation: 'SUM' },
        { indicateur, referentiel: { publicId: refRegion }, fonctionAgregation: 'SUM' },
        { indicateur, referentiel: { publicId: refDept }, fonctionAgregation: 'NONE' },
      )
      await fixtures.relation(
        {
          parent: { publicId: pays, referentiel: { publicId: refPays } },
          child: { publicId: region, referentiel: { publicId: refRegion } },
        },
        {
          parent: { publicId: region },
          child: { publicId: dept1, referentiel: { publicId: refDept } },
        },
        {
          parent: { publicId: region },
          child: { publicId: dept2, referentiel: { publicId: refDept } },
        },
      )
      await fixtures.modalite(
        { publicId: franceTravail, nom: 'France Travail', niveau: { axe } },
        { publicId: caf, nom: 'CAF', niveau: { axe } },
      )
      await fixtures.indicateurAxe({ indicateur, axe, fonction: 'SUM', ordre: 1 })
      await fixtures.valeurAvancement(
        {
          indicateur,
          individu: { publicId: dept1 },
          date: '2025-01-01',
          valeur: 1,
          combinaison: { modalites: [{ publicId: franceTravail }] },
        },
        {
          indicateur,
          individu: { publicId: dept1 },
          date: '2025-01-01',
          valeur: 2,
          combinaison: { modalites: [{ publicId: caf }] },
        },
        {
          indicateur,
          individu: { publicId: dept2 },
          date: '2025-01-01',
          valeur: 10,
          combinaison: { modalites: [{ publicId: franceTravail }] },
        },
      )
      const apiKey = await fixtures.apiKey({
        permissions: [{ indicateur, action: IndicateurPermissionAction.READ }],
      })

      const result = await runAsPrincipal(apiKey.id, () =>
        listValeursByCombinaison({
          indicateurPublicId: indicateur.publicId,
          params: { individu: pays },
        }),
      )

      const valeurByKey = Object.fromEntries(
        result
          ._unsafeUnwrap()
          .items.map((item) => [
            item.modalites.join(','),
            item.valeurs.map(({ valeur }) => valeur),
          ]),
      )
      expect(valeurByKey).toEqual({ '': [13], [franceTravail]: [11], [caf]: [2] })
    }),
  )

  it(
    'renvoie la seule série d’un indicateur sans axe',
    integrationTest(async () => {
      await fixtures.feature({ key: 'TABLEAU_VALEURS', etat: 'ACTIVE' })
      const indicateur = { publicId: testIndicateurNumericId() }
      const individu = { publicId: testDeptId() }
      await fixtures.valeurAvancement(
        { indicateur, individu, date: '2025-01-01', valeur: 3 },
        { indicateur, individu, date: '2025-02-01', valeur: 8 },
      )
      const apiKey = await fixtures.apiKey({
        permissions: [{ indicateur, action: IndicateurPermissionAction.READ }],
      })

      const result = await runAsPrincipal(apiKey.id, () =>
        listValeursByCombinaison({
          indicateurPublicId: indicateur.publicId,
          params: { individu: individu.publicId },
        }),
      )

      const { items } = result._unsafeUnwrap()
      expect(
        items.map((item) => ({
          modalites: item.modalites,
          valeurs: item.valeurs.map(({ date, valeur, type }) => ({ date, valeur, type })),
        })),
      ).toEqual([
        {
          modalites: [],
          valeurs: [
            { date: '2025-01-01', valeur: 3, type: 'saisie' },
            { date: '2025-02-01', valeur: 8, type: 'saisie' },
          ],
        },
      ])
    }),
  )

  it(
    'renvoie les points dérivés sans leurs contributions',
    integrationTest(async () => {
      await fixtures.feature({ key: 'TABLEAU_VALEURS', etat: 'ACTIVE' })
      const context = await seedTwoAxes()

      const result = await runAsPrincipal(context.apiKeyId, () =>
        listValeursByCombinaison({
          indicateurPublicId: context.indicateurId,
          params: { individu: context.individuId },
        }),
      )

      const tous = result._unsafeUnwrap().items.find((item) => item.modalites.length === 0)
      expect(tous?.valeurs[0]).toEqual({
        indicateur: context.indicateurId,
        individu: context.individuId,
        date: '2025-01-01',
        valeur: 5,
        type: 'derivee',
        fonctionAgregation: expect.any(String),
        couverture: expect.anything(),
      })
    }),
  )

  it(
    'renvoie une liste vide pour un individu inconnu',
    integrationTest(async () => {
      await fixtures.feature({ key: 'TABLEAU_VALEURS', etat: 'ACTIVE' })
      const context = await seedTwoAxes()

      const result = await runAsPrincipal(context.apiKeyId, () =>
        listValeursByCombinaison({
          indicateurPublicId: context.indicateurId,
          params: { individu: testDeptId() },
        }),
      )

      expect(result._unsafeUnwrap()).toEqual({ items: [] })
    }),
  )

  it(
    'renvoie 404 quand la feature est désactivée',
    integrationTest(async () => {
      await fixtures.feature({ key: 'TABLEAU_VALEURS', etat: 'DESACTIVE' })
      const context = await seedTwoAxes()

      await expect(
        runAsPrincipal(context.apiKeyId, () =>
          listValeursByCombinaison({
            indicateurPublicId: context.indicateurId,
            params: { individu: context.individuId },
          }),
        ),
      ).rejects.toBeInstanceOf(NotFoundError)
    }),
  )

  it(
    'refuse un indicateur dont les axes donnent trop de combinaisons',
    integrationTest(async () => {
      await fixtures.feature({ key: 'TABLEAU_VALEURS', etat: 'ACTIVE' })
      const indicateur = { publicId: testIndicateurNumericId() }
      const individu = { publicId: testDeptId() }
      const [operateur, type] = [{ publicId: testAxeId() }, { publicId: testAxeId() }]
      // 45 modalités par axe : (45 + 1) × (45 + 1) = 2 116 combinaisons, « Tous » compris.
      for (const axe of [operateur, type]) {
        for (const publicId of Array.from({ length: 45 }, testModaliteId)) {
          await fixtures.modalite({ publicId, niveau: { axe } })
        }
      }
      await fixtures.indicateurAxe(
        { indicateur, axe: operateur, fonction: 'SUM', ordre: 1 },
        { indicateur, axe: type, fonction: 'SUM', ordre: 2 },
      )
      await fixtures.individu(individu)
      const apiKey = await fixtures.apiKey({
        permissions: [{ indicateur, action: IndicateurPermissionAction.READ }],
      })

      const result = await runAsPrincipal(apiKey.id, () =>
        listValeursByCombinaison({
          indicateurPublicId: indicateur.publicId,
          params: { individu: individu.publicId },
        }),
      )

      expect(result._unsafeUnwrapErr()).toEqual({
        type: 'TROP_DE_COMBINAISONS',
        combinaisons: 2116,
        max: 2000,
      })
    }),
  )
})
