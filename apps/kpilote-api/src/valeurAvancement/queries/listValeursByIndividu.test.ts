import { describe, expect, it } from 'vitest'

import { NotFoundError } from '@/framework/errors/AppError'
import { IndicateurPermissionAction } from '@/generated/prisma/enums'
import { fixtures } from '@/test/fixtures'
import { integrationTest } from '@/test/integrationTest'
import {
  testAxeId,
  testIndicateurId,
  testIndividuId,
  testModaliteId,
  testReferentielIds,
} from '@/test/randomIds'
import { runAsPrincipal } from '@/test/runAsPrincipal'
import { listValeursByIndividu } from '@/valeurAvancement/queries/listValeursByIndividu'

// Une région agrégée en somme sur deux départements, détaillés par opérateur (France Travail,
// CAF). Le second département n'a jamais de valeur à la CAF.
const seedRegion = async () => {
  const indicateur = { publicId: testIndicateurId() }
  const [referentielRegion, referentielDepartement] = testReferentielIds(2)
  const [region, premierDepartement, secondDepartement] = [
    testIndividuId(),
    testIndividuId(),
    testIndividuId(),
  ]
  const axe = { publicId: testAxeId() }
  const [franceTravail, caf] = [testModaliteId(), testModaliteId()]
  await fixtures.indicateurReferentiel(
    { indicateur, referentiel: { publicId: referentielRegion }, fonctionAgregation: 'SUM' },
    { indicateur, referentiel: { publicId: referentielDepartement }, fonctionAgregation: 'NONE' },
  )
  await fixtures.relation(
    {
      parent: { publicId: region, referentiel: { publicId: referentielRegion } },
      child: { publicId: premierDepartement, referentiel: { publicId: referentielDepartement } },
    },
    {
      parent: { publicId: region },
      child: { publicId: secondDepartement, referentiel: { publicId: referentielDepartement } },
    },
  )
  await fixtures.modalite(
    { publicId: franceTravail, nom: 'France Travail', niveau: { axe } },
    { publicId: caf, nom: 'CAF', niveau: { axe } },
  )
  await fixtures.indicateurAxe({ indicateur, axe, fonction: 'SUM', ordre: 1 })
  const saisie = ({
    individu,
    modalite,
    valeur,
  }: {
    individu: string
    modalite: string
    valeur: number
  }) =>
    fixtures.valeurAvancement({
      indicateur,
      individu: { publicId: individu },
      date: '2025-01-01',
      valeur,
      combinaison: { modalites: [{ publicId: modalite }] },
    })
  await saisie({ individu: premierDepartement, modalite: franceTravail, valeur: 1 })
  await saisie({ individu: premierDepartement, modalite: caf, valeur: 2 })
  await saisie({ individu: secondDepartement, modalite: franceTravail, valeur: 10 })
  const apiKey = await fixtures.apiKey({
    permissions: [{ indicateur, action: IndicateurPermissionAction.READ }],
  })
  return {
    apiKeyId: apiKey.id,
    indicateurId: indicateur.publicId,
    region,
    premierDepartement,
    secondDepartement,
    franceTravail,
    caf,
  }
}

describe.concurrent('listValeursByIndividu', () => {
  it(
    'renvoie la série de chaque individu, sans les contributions des points dérivés',
    integrationTest(async () => {
      await fixtures.feature({ key: 'TABLEAU_VALEURS', etat: 'ACTIVE' })
      const context = await seedRegion()

      const result = await runAsPrincipal(context.apiKeyId, () =>
        listValeursByIndividu({
          indicateurPublicId: context.indicateurId,
          params: { individus: [context.region, context.premierDepartement] },
        }),
      )

      expect(result._unsafeUnwrap().items).toEqual([
        {
          individu: context.region,
          valeurs: [
            {
              indicateur: context.indicateurId,
              individu: context.region,
              date: '2025-01-01',
              valeur: 13,
              type: 'derivee',
              fonctionAgregation: 'SUM',
              couverture: { nbEnfantsAvecValeur: 2, nbEnfantsTotal: 2 },
            },
          ],
        },
        {
          individu: context.premierDepartement,
          valeurs: [
            {
              indicateur: context.indicateurId,
              individu: context.premierDepartement,
              date: '2025-01-01',
              valeur: 3,
              type: 'derivee',
              fonctionAgregation: 'SUM',
              couverture: { nbEnfantsAvecValeur: 2, nbEnfantsTotal: 2 },
            },
          ],
        },
      ])
    }),
  )

  it(
    'lit la combinaison demandée et omet un individu qui n’y a aucune valeur',
    integrationTest(async () => {
      await fixtures.feature({ key: 'TABLEAU_VALEURS', etat: 'ACTIVE' })
      const context = await seedRegion()

      const result = await runAsPrincipal(context.apiKeyId, () =>
        listValeursByIndividu({
          indicateurPublicId: context.indicateurId,
          params: {
            individus: [context.premierDepartement, context.secondDepartement, testIndividuId()],
            modalites: [context.caf],
          },
        }),
      )

      expect(
        result
          ._unsafeUnwrap()
          .items.map((item) => ({ individu: item.individu, valeurs: item.valeurs.length })),
      ).toEqual([{ individu: context.premierDepartement, valeurs: 1 }])
    }),
  )

  it(
    'refuse une modalité qui n’est pas sur un axe de l’indicateur',
    integrationTest(async () => {
      await fixtures.feature({ key: 'TABLEAU_VALEURS', etat: 'ACTIVE' })
      const context = await seedRegion()
      const inconnue = testModaliteId()

      const result = await runAsPrincipal(context.apiKeyId, () =>
        listValeursByIndividu({
          indicateurPublicId: context.indicateurId,
          params: { individus: [context.region], modalites: [inconnue] },
        }),
      )

      expect(result._unsafeUnwrapErr()).toMatchObject({
        type: 'MODALITE_INCONNUE',
        modalites: [inconnue],
      })
    }),
  )

  it(
    'renvoie 404 quand la feature est désactivée',
    integrationTest(async () => {
      await fixtures.feature({ key: 'TABLEAU_VALEURS', etat: 'DESACTIVE' })
      const context = await seedRegion()

      await expect(
        runAsPrincipal(context.apiKeyId, () =>
          listValeursByIndividu({
            indicateurPublicId: context.indicateurId,
            params: { individus: [context.region] },
          }),
        ),
      ).rejects.toBeInstanceOf(NotFoundError)
    }),
  )
})
