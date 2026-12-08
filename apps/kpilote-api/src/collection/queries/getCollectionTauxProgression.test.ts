import { CollectionPermissionAction } from '@/generated/prisma/enums'
import { describe, expect, it } from 'vitest'

import { getCollectionTauxProgression } from '@/collection/queries/getCollectionTauxProgression'
import { db } from '@/framework/persistence/dbStore'
import { fixtures } from '@/test/fixtures'
import { integrationTest } from '@/test/integrationTest'
import { testCollectionId, testDeptId, testIndicateurId, testReferentielId } from '@/test/randomIds'
import { runAsPrincipal } from '@/test/runAsPrincipal'

describe.concurrent('getCollectionTauxProgression', () => {
  it(
    'retourne null avec contributions vides pour une collection vide',
    integrationTest(async () => {
      await fixtures.collection({
        publicId: 'COL-PROG-EMPTY',
        visibilite: 'PUBLIC',
      })
      const deptId = testDeptId()
      const apiKey = await fixtures.apiKey()

      const result = await runAsPrincipal(apiKey.id, () =>
        getCollectionTauxProgression({
          collectionPublicId: 'COL-PROG-EMPTY',
          query: { individu: deptId },
        }),
      )

      expect(result._unsafeUnwrap()).toEqual({
        collection: 'COL-PROG-EMPTY',
        individu: deptId,
        tauxProgression: null,
        raisonSansTaux: 'COLLECTION_VIDE',
        contributions: [],
      })
    }),
  )

  it(
    'calcule la moyenne arithmétique des derniers taux quand tous les indicateurs sont calculables',
    integrationTest(async () => {
      const refId = testReferentielId()
      const deptId = testDeptId()
      const indA = testIndicateurId()
      const indB = testIndicateurId()

      // Indicateur A : valeur 50 / cible 100 → 50 %
      await fixtures.indicateurReferentiel({
        indicateur: { publicId: indA },
        referentiel: { publicId: refId },
      })
      await fixtures.valeurAvancement({
        indicateur: { publicId: indA },
        individu: { publicId: deptId, referentiel: { publicId: refId } },
        date: '2024-06-01',
        valeur: 50,
      })
      await fixtures.objectifIndicateurIndividu({
        indicateur: { publicId: indA },
        individu: { publicId: deptId },
        dateCible: '2024-12-31',
        valeurCible: 100,
      })

      // Indicateur B : valeur 80 / cible 100 → 80 %
      await fixtures.indicateurReferentiel({
        indicateur: { publicId: indB },
        referentiel: { publicId: refId },
      })
      await fixtures.valeurAvancement({
        indicateur: { publicId: indB },
        individu: { publicId: deptId, referentiel: { publicId: refId } },
        date: '2024-06-01',
        valeur: 80,
      })
      await fixtures.objectifIndicateurIndividu({
        indicateur: { publicId: indB },
        individu: { publicId: deptId },
        dateCible: '2024-12-31',
        valeurCible: 100,
      })

      await fixtures.collection({
        publicId: 'COL-PROG-OK',
        visibilite: 'PUBLIC',
        indicateurs: [{ publicId: indA }, { publicId: indB }],
      })
      const apiKey = await fixtures.apiKey()

      const result = await runAsPrincipal(apiKey.id, () =>
        getCollectionTauxProgression({
          collectionPublicId: 'COL-PROG-OK',
          query: { individu: deptId },
        }),
      )

      const data = result._unsafeUnwrap()
      expect(data.tauxProgression).toBe(65)
      expect(data.contributions).toEqual([
        {
          indicateur: indA,
          tauxProgression: 50,
          date: '2024-06-01',
          ponderation: 1,
          sensSouhaite: 'HAUSSE',
        },
        {
          indicateur: indB,
          tauxProgression: 80,
          date: '2024-06-01',
          ponderation: 1,
          sensSouhaite: 'HAUSSE',
        },
      ])
    }),
  )

  it(
    "retourne null si un indicateur n'a pas d'objectif (tout-ou-rien)",
    integrationTest(async () => {
      const refId = testReferentielId()
      const deptId = testDeptId()
      const indOk = testIndicateurId()
      const indSansObjectif = testIndicateurId()

      await fixtures.indicateurReferentiel({
        indicateur: { publicId: indOk },
        referentiel: { publicId: refId },
      })
      await fixtures.valeurAvancement({
        indicateur: { publicId: indOk },
        individu: { publicId: deptId, referentiel: { publicId: refId } },
        date: '2024-06-01',
        valeur: 50,
      })
      await fixtures.objectifIndicateurIndividu({
        indicateur: { publicId: indOk },
        individu: { publicId: deptId },
        dateCible: '2024-12-31',
        valeurCible: 100,
      })

      // indSansObjectif a une valeur mais aucun objectif → non calculable
      await fixtures.indicateurReferentiel({
        indicateur: { publicId: indSansObjectif },
        referentiel: { publicId: refId },
      })
      await fixtures.valeurAvancement({
        indicateur: { publicId: indSansObjectif },
        individu: { publicId: deptId, referentiel: { publicId: refId } },
        date: '2024-06-01',
        valeur: 30,
      })

      await fixtures.collection({
        publicId: 'COL-PROG-NO-OBJ',
        visibilite: 'PUBLIC',
        indicateurs: [{ publicId: indOk }, { publicId: indSansObjectif }],
      })
      const apiKey = await fixtures.apiKey()

      const result = await runAsPrincipal(apiKey.id, () =>
        getCollectionTauxProgression({
          collectionPublicId: 'COL-PROG-NO-OBJ',
          query: { individu: deptId },
        }),
      )

      const data = result._unsafeUnwrap()
      expect(data.tauxProgression).toBeNull()
      expect(data.contributions).toEqual([
        {
          indicateur: indOk,
          tauxProgression: 50,
          date: '2024-06-01',
          ponderation: 1,
          sensSouhaite: 'HAUSSE',
        },
        {
          indicateur: indSansObjectif,
          tauxProgression: null,
          date: null,
          ponderation: 1,
          sensSouhaite: 'HAUSSE',
        },
      ])
    }),
  )

  it(
    "retourne null si un indicateur n'a aucune valeur",
    integrationTest(async () => {
      const refId = testReferentielId()
      const deptId = testDeptId()
      const indOk = testIndicateurId()
      const indSansValeur = testIndicateurId()

      await fixtures.indicateurReferentiel({
        indicateur: { publicId: indOk },
        referentiel: { publicId: refId },
      })
      await fixtures.valeurAvancement({
        indicateur: { publicId: indOk },
        individu: { publicId: deptId, referentiel: { publicId: refId } },
        date: '2024-06-01',
        valeur: 50,
      })
      await fixtures.objectifIndicateurIndividu({
        indicateur: { publicId: indOk },
        individu: { publicId: deptId },
        dateCible: '2024-12-31',
        valeurCible: 100,
      })

      // indSansValeur : objectif uniquement, jamais de saisie
      await fixtures.indicateurReferentiel({
        indicateur: { publicId: indSansValeur },
        referentiel: { publicId: refId },
      })
      await fixtures.objectifIndicateurIndividu({
        indicateur: { publicId: indSansValeur },
        individu: { publicId: deptId, referentiel: { publicId: refId } },
        dateCible: '2024-12-31',
        valeurCible: 100,
      })

      await fixtures.collection({
        publicId: 'COL-PROG-NO-VAL',
        visibilite: 'PUBLIC',
        indicateurs: [{ publicId: indOk }, { publicId: indSansValeur }],
      })
      const apiKey = await fixtures.apiKey()

      const result = await runAsPrincipal(apiKey.id, () =>
        getCollectionTauxProgression({
          collectionPublicId: 'COL-PROG-NO-VAL',
          query: { individu: deptId },
        }),
      )

      const data = result._unsafeUnwrap()
      expect(data.tauxProgression).toBeNull()
      expect(data.contributions[1]).toEqual({
        indicateur: indSansValeur,
        tauxProgression: null,
        date: null,
        ponderation: 1,
        sensSouhaite: 'HAUSSE',
      })
    }),
  )

  it(
    'retourne null si le dernier point a valeurCible=0 (taux indicateur null)',
    integrationTest(async () => {
      const refId = testReferentielId()
      const deptId = testDeptId()
      const indZero = testIndicateurId()

      await fixtures.indicateurReferentiel({
        indicateur: { publicId: indZero },
        referentiel: { publicId: refId },
      })
      await fixtures.valeurAvancement({
        indicateur: { publicId: indZero },
        individu: { publicId: deptId, referentiel: { publicId: refId } },
        date: '2024-06-01',
        valeur: 42,
      })
      await fixtures.objectifIndicateurIndividu({
        indicateur: { publicId: indZero },
        individu: { publicId: deptId },
        dateCible: '2024-12-31',
        valeurCible: 0,
      })

      await fixtures.collection({
        publicId: 'COL-PROG-ZERO',
        visibilite: 'PUBLIC',
        indicateurs: [{ publicId: indZero }],
      })
      const apiKey = await fixtures.apiKey()

      const result = await runAsPrincipal(apiKey.id, () =>
        getCollectionTauxProgression({
          collectionPublicId: 'COL-PROG-ZERO',
          query: { individu: deptId },
        }),
      )

      const data = result._unsafeUnwrap()
      expect(data.tauxProgression).toBeNull()
      expect(data.contributions).toEqual([
        {
          indicateur: indZero,
          tauxProgression: null,
          date: '2024-06-01',
          ponderation: 1,
          sensSouhaite: 'HAUSSE',
        },
      ])
    }),
  )

  it(
    "retient le dernier bucket (le plus récent) parmi plusieurs valeurs d'un indicateur",
    integrationTest(async () => {
      const refId = testReferentielId()
      const deptId = testDeptId()
      const indH = testIndicateurId()

      await fixtures.indicateurReferentiel({
        indicateur: { publicId: indH },
        referentiel: { publicId: refId },
      })
      await fixtures.valeurAvancement(
        {
          indicateur: { publicId: indH },
          individu: { publicId: deptId, referentiel: { publicId: refId } },
          date: '2024-03-01',
          valeur: 20,
        },
        {
          indicateur: { publicId: indH },
          individu: { publicId: deptId, referentiel: { publicId: refId } },
          date: '2024-09-01',
          valeur: 90,
        },
      )
      await fixtures.objectifIndicateurIndividu({
        indicateur: { publicId: indH },
        individu: { publicId: deptId },
        dateCible: '2024-12-31',
        valeurCible: 100,
      })

      await fixtures.collection({
        publicId: 'COL-PROG-HIST',
        visibilite: 'PUBLIC',
        indicateurs: [{ publicId: indH }],
      })
      const apiKey = await fixtures.apiKey()

      const result = await runAsPrincipal(apiKey.id, () =>
        getCollectionTauxProgression({
          collectionPublicId: 'COL-PROG-HIST',
          query: { individu: deptId },
        }),
      )

      const data = result._unsafeUnwrap()
      expect(data.tauxProgression).toBe(90)
      expect(data.contributions[0]).toEqual({
        indicateur: indH,
        tauxProgression: 90,
        date: '2024-09-01',
        ponderation: 1,
        sensSouhaite: 'HAUSSE',
      })
    }),
  )

  it(
    "lève une erreur 404 si l'individu est inconnu",
    integrationTest(async () => {
      const indA = testIndicateurId()
      await fixtures.indicateur({ publicId: indA })
      await fixtures.collection({
        publicId: 'COL-PROG-INCONNU',
        visibilite: 'PUBLIC',
        indicateurs: [{ publicId: indA }],
      })
      const apiKey = await fixtures.apiKey()

      await expect(
        runAsPrincipal(apiKey.id, () =>
          getCollectionTauxProgression({
            collectionPublicId: 'COL-PROG-INCONNU',
            query: { individu: 'DEPT-INCONNU' },
          }),
        ),
      ).rejects.toThrow()
    }),
  )

  it(
    'lève une erreur sur une collection PRIVE sans permission',
    integrationTest(async () => {
      await fixtures.collection({
        publicId: 'COL-PROG-PRIV',
        visibilite: 'PRIVE',
      })
      const apiKey = await fixtures.apiKey()

      await expect(
        runAsPrincipal(apiKey.id, () =>
          getCollectionTauxProgression({
            collectionPublicId: 'COL-PROG-PRIV',
            query: { individu: testDeptId() },
          }),
        ),
      ).rejects.toThrow()
    }),
  )

  it(
    "autorise l'accès à une collection PRIVE avec permission READ",
    integrationTest(async () => {
      const refId = testReferentielId()
      const deptId = testDeptId()
      const indA = testIndicateurId()
      await fixtures.indicateurReferentiel({
        indicateur: { publicId: indA },
        referentiel: { publicId: refId },
      })
      await fixtures.valeurAvancement({
        indicateur: { publicId: indA },
        individu: { publicId: deptId, referentiel: { publicId: refId } },
        date: '2024-06-01',
        valeur: 25,
      })
      await fixtures.objectifIndicateurIndividu({
        indicateur: { publicId: indA },
        individu: { publicId: deptId },
        dateCible: '2024-12-31',
        valeurCible: 100,
      })
      await fixtures.collection({
        publicId: 'COL-PROG-PRIV-OK',
        visibilite: 'PRIVE',
        indicateurs: [{ publicId: indA }],
      })
      const apiKey = await fixtures.apiKey({
        collectionPermissions: [
          { collection: { publicId: 'COL-PROG-PRIV-OK' }, action: CollectionPermissionAction.READ },
        ],
      })

      const result = await runAsPrincipal(apiKey.id, () =>
        getCollectionTauxProgression({
          collectionPublicId: 'COL-PROG-PRIV-OK',
          query: { individu: deptId },
        }),
      )

      expect(result._unsafeUnwrap().tauxProgression).toBe(25)
    }),
  )

  // Indicateur A à la hausse : 50 / 100 → 50 %. Indicateur B à la baisse :
  // parti de 10, à 7, visé à 6 → 75 % du chemin parcouru.
  const creerCollectionHausseEtBaisse = async () => {
    const refId = testReferentielId()
    const deptId = testDeptId()
    const indA = testIndicateurId()
    const indB = testIndicateurId()
    const colId = testCollectionId()
    const indicateurs = [
      { publicId: indA, sensSouhaite: 'HAUSSE' as const, valeur: 50, valeurCible: 100 },
      { publicId: indB, sensSouhaite: 'BAISSE' as const, valeur: 7, valeurCible: 6 },
    ]
    for (const { publicId, sensSouhaite, valeur, valeurCible } of indicateurs) {
      await fixtures.indicateurReferentiel({
        indicateur: { publicId, sensSouhaite },
        referentiel: { publicId: refId },
      })
      await fixtures.valeurAvancement({
        indicateur: { publicId },
        individu: { publicId: deptId, referentiel: { publicId: refId } },
        date: '2024-06-01',
        valeur,
      })
      await fixtures.objectifIndicateurIndividu({
        indicateur: { publicId },
        individu: { publicId: deptId },
        dateCible: '2024-12-31',
        valeurCible,
      })
    }
    await fixtures.valeurAvancement({
      indicateur: { publicId: indB },
      individu: { publicId: deptId },
      date: '2024-01-01',
      valeur: 10,
    })
    await fixtures.collection({
      publicId: colId,
      visibilite: 'PUBLIC',
      indicateurs: [{ publicId: indA }, { publicId: indB }],
    })
    return { deptId, indA, indB, colId }
  }

  it(
    'compte un indicateur à la baisse dans la moyenne pondérée',
    integrationTest(async () => {
      const { deptId, indA, indB, colId } = await creerCollectionHausseEtBaisse()
      const apiKey = await fixtures.apiKey()

      const result = await runAsPrincipal(apiKey.id, () =>
        getCollectionTauxProgression({ collectionPublicId: colId, query: { individu: deptId } }),
      )

      const data = result._unsafeUnwrap()
      expect(data.tauxProgression).toBe(62.5)
      expect(data.raisonSansTaux).toBeNull()
      expect(data.contributions).toEqual([
        {
          indicateur: indA,
          tauxProgression: 50,
          date: '2024-06-01',
          ponderation: 1,
          sensSouhaite: 'HAUSSE',
        },
        {
          indicateur: indB,
          tauxProgression: 75,
          date: '2024-06-01',
          ponderation: 1,
          sensSouhaite: 'BAISSE',
        },
      ])
    }),
  )

  it(
    'reste sans taux quand l’indicateur à la baisse n’en a pas, comme pour tout indicateur non calculable',
    integrationTest(async () => {
      const { deptId, indB, colId } = await creerCollectionHausseEtBaisse()
      // Une cible au-dessus de la valeur initiale (10) : aucun chemin à parcourir.
      await fixtures.objectifIndicateurIndividu({
        indicateur: { publicId: indB },
        individu: { publicId: deptId },
        dateCible: '2024-12-31',
        valeurCible: 12,
      })
      const apiKey = await fixtures.apiKey()

      const result = await runAsPrincipal(apiKey.id, () =>
        getCollectionTauxProgression({ collectionPublicId: colId, query: { individu: deptId } }),
      )

      const data = result._unsafeUnwrap()
      expect(data.tauxProgression).toBeNull()
      expect(data.raisonSansTaux).toBe('INDICATEUR_NON_CALCULABLE')
      expect(data.contributions.find(({ indicateur }) => indicateur === indB)).toMatchObject({
        tauxProgression: null,
        sensSouhaite: 'BAISSE',
      })
    }),
  )

  it(
    'ignore un indicateur à la baisse de pondération 0',
    integrationTest(async () => {
      const { deptId, indB, colId } = await creerCollectionHausseEtBaisse()
      await db().collectionIndicateur.updateMany({
        where: { collection: { publicId: colId }, indicateur: { publicId: indB } },
        data: { ponderation: 0 },
      })
      const apiKey = await fixtures.apiKey()

      const result = await runAsPrincipal(apiKey.id, () =>
        getCollectionTauxProgression({ collectionPublicId: colId, query: { individu: deptId } }),
      )

      const data = result._unsafeUnwrap()
      expect(data.tauxProgression).toBe(50)
      expect(data.raisonSansTaux).toBeNull()
    }),
  )
})
