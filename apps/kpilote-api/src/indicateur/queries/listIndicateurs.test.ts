import { CollectionPermissionAction, IndicateurPermissionAction } from '@/generated/prisma/enums'
import { describe, expect, it } from 'vitest'

import { db } from '@/framework/persistence/dbStore'
import { encodeSegmentCursor } from '@/framework/persistence/paginateBySegments'
import { countIndicateurSituations } from '@/indicateur/queries/countIndicateurSituations'
import { listIndicateurs } from '@/indicateur/queries/listIndicateurs'
import { fixtures } from '@/test/fixtures'
import { integrationTest } from '@/test/integrationTest'
import {
  testCollectionId,
  testDeptId,
  testIndicateurIds,
  testReferentielId,
  testReferentielIds,
} from '@/test/randomIds'
import { runAsAdmin, runAsPrincipal, runAsUser } from '@/test/runAsPrincipal'

describe.concurrent('listIndicateurs', () => {
  it(
    "retourne une liste vide quand aucun indicateur n'existe",
    integrationTest(async () => {
      const apiKey = await fixtures.apiKey()
      const result = await runAsPrincipal(apiKey.id, () => listIndicateurs({ query: {} }))

      expect(result.isOk()).toBe(true)
      expect(result._unsafeUnwrap()).toEqual({
        items: [],
        pagination: { cursor: null, hasMore: false },
        total: 0,
      })
    }),
  )

  it(
    "n'inclut que les indicateurs sur lesquels le principal a une permission",
    integrationTest(async () => {
      const [accessible, hidden] = testIndicateurIds(2)
      await fixtures.indicateur({ publicId: accessible }, { publicId: hidden })
      const apiKey = await fixtures.apiKey({
        permissions: [
          { indicateur: { publicId: accessible }, action: IndicateurPermissionAction.READ },
        ],
      })

      const result = await runAsPrincipal(apiKey.id, () => listIndicateurs({ query: {} }))

      const value = result._unsafeUnwrap()
      expect(value.items.map((i) => i.id)).toEqual([accessible])
      expect(value.total).toBe(1)
    }),
  )

  it(
    "inclut les indicateurs PUBLIC sur lesquels le principal n'a aucune permission",
    integrationTest(async () => {
      const [pub, priv] = testIndicateurIds(2)
      await fixtures.indicateur(
        { publicId: pub, visibilite: 'PUBLIC' },
        { publicId: priv, visibilite: 'PRIVE' },
      )
      const apiKey = await fixtures.apiKey()

      const result = await runAsPrincipal(apiKey.id, () => listIndicateurs({ query: {} }))

      const value = result._unsafeUnwrap()
      expect(value.items.map((i) => i.id)).toEqual([pub])
      expect(value.items.map((i) => i.visibilite)).toEqual(['PUBLIC'])
    }),
  )

  it(
    'propage READ via les permissions collection : un principal qui a accès à une collection voit ses indicateurs PRIVE',
    integrationTest(async () => {
      const [viaCollection, hidden] = testIndicateurIds(2)
      const colPropag = testCollectionId()
      await fixtures.indicateur(
        { publicId: viaCollection, visibilite: 'PRIVE' },
        { publicId: hidden, visibilite: 'PRIVE' },
      )
      await fixtures.collection({
        publicId: colPropag,
        visibilite: 'PRIVE',
        indicateurs: [{ publicId: viaCollection }],
      })
      const apiKey = await fixtures.apiKey({
        collectionPermissions: [
          { collection: { publicId: colPropag }, action: CollectionPermissionAction.READ },
        ],
      })

      const result = await runAsPrincipal(apiKey.id, () => listIndicateurs({ query: {} }))

      const value = result._unsafeUnwrap()
      expect(value.items.map((i) => i.id)).toEqual([viaCollection])
      expect(value.total).toBe(1)
    }),
  )

  it(
    'la propagation collection → indicateur fonctionne aussi avec WRITE sur la collection',
    integrationTest(async () => {
      const [viaCollection] = testIndicateurIds(1)
      const colPropag = testCollectionId()
      await fixtures.indicateur({ publicId: viaCollection, visibilite: 'PRIVE' })
      await fixtures.collection({
        publicId: colPropag,
        visibilite: 'PRIVE',
        indicateurs: [{ publicId: viaCollection }],
      })
      const apiKey = await fixtures.apiKey({
        collectionPermissions: [
          { collection: { publicId: colPropag }, action: CollectionPermissionAction.WRITE_COMMENT },
        ],
      })

      const result = await runAsPrincipal(apiKey.id, () => listIndicateurs({ query: {} }))

      const value = result._unsafeUnwrap()
      expect(value.items.map((i) => i.id)).toEqual([viaCollection])
    }),
  )

  it(
    'retourne tous les indicateurs autorisés quand leur nombre est inférieur à la taille de page',
    integrationTest(async () => {
      const [ind1, ind2, ind3] = testIndicateurIds(3)
      await fixtures.indicateur(
        { publicId: ind1, nom: 'Alpha' },
        { publicId: ind2, nom: 'Bravo' },
        { publicId: ind3, nom: 'Charlie' },
      )
      const apiKey = await fixtures.apiKey({
        permissions: [
          { indicateur: { publicId: ind1 }, action: IndicateurPermissionAction.READ },
          { indicateur: { publicId: ind2 }, action: IndicateurPermissionAction.READ },
          { indicateur: { publicId: ind3 }, action: IndicateurPermissionAction.READ },
        ],
      })

      const result = await runAsPrincipal(apiKey.id, () => listIndicateurs({ query: {} }))

      const value = result._unsafeUnwrap()
      expect(value.items.map((i) => i.id)).toEqual([ind1, ind2, ind3])
      expect(value.pagination).toEqual({ cursor: null, hasMore: false })
      expect(value.total).toBe(3)
    }),
  )

  it(
    "pagine quand le nombre d'indicateurs dépasse la taille de page",
    integrationTest(async () => {
      const ids = testIndicateurIds(6)
      const created = await fixtures.indicateur(
        { publicId: ids[0] },
        { publicId: ids[1] },
        { publicId: ids[2] },
        { publicId: ids[3] },
        { publicId: ids[4] },
        { publicId: ids[5] },
      )
      const apiKey = await fixtures.apiKey({
        permissions: ids.map((publicId) => ({
          indicateur: { publicId },
          action: IndicateurPermissionAction.READ,
        })),
      })

      const result = await runAsPrincipal(apiKey.id, () =>
        listIndicateurs({ query: { pageSize: 5 } }),
      )

      const value = result._unsafeUnwrap()
      expect(value.items.map((i) => i.id)).toEqual(ids.slice(0, 5))
      expect(value.pagination).toEqual({
        cursor: encodeSegmentCursor({ segment: 0, id: created[4]!.id }),
        hasMore: true,
      })
      expect(value.total).toBe(6)
    }),
  )

  it(
    'retourne la page suivante en utilisant le cursor',
    integrationTest(async () => {
      const ids = testIndicateurIds(6)
      const created = await fixtures.indicateur(
        { publicId: ids[0] },
        { publicId: ids[1] },
        { publicId: ids[2] },
        { publicId: ids[3] },
        { publicId: ids[4] },
        { publicId: ids[5] },
      )
      const apiKey = await fixtures.apiKey({
        permissions: ids.map((publicId) => ({
          indicateur: { publicId },
          action: IndicateurPermissionAction.READ,
        })),
      })

      const result = await runAsPrincipal(apiKey.id, () =>
        listIndicateurs({
          query: { cursor: encodeSegmentCursor({ segment: 0, id: created[4]!.id }) },
        }),
      )

      const value = result._unsafeUnwrap()
      expect(value.items.map((i) => i.id)).toEqual([ids[5]])
      expect(value.pagination).toEqual({ cursor: null, hasMore: false })
      expect(value.total).toBe(6)
    }),
  )

  it(
    'filtre les indicateurs par recherche de manière case-insensitive',
    integrationTest(async () => {
      const [ind1, ind2, ind3] = testIndicateurIds(3)
      await fixtures.indicateur(
        { publicId: ind1, nom: 'Taux de satisfaction' },
        { publicId: ind2, nom: 'Délai moyen' },
        { publicId: ind3, nom: 'SATISFACTION client' },
      )
      const apiKey = await fixtures.apiKey({
        permissions: [
          { indicateur: { publicId: ind1 }, action: IndicateurPermissionAction.READ },
          { indicateur: { publicId: ind2 }, action: IndicateurPermissionAction.READ },
          { indicateur: { publicId: ind3 }, action: IndicateurPermissionAction.READ },
        ],
      })

      const result = await runAsPrincipal(apiKey.id, () =>
        listIndicateurs({ query: { recherche: 'satisfaction' } }),
      )

      const value = result._unsafeUnwrap()
      expect(value.items.map((i) => i.id)).toEqual([ind1, ind3])
      expect(value.pagination).toEqual({ cursor: null, hasMore: false })
      expect(value.total).toBe(2)
    }),
  )

  it(
    'combine la recherche et la pagination',
    integrationTest(async () => {
      const ids = testIndicateurIds(7)
      const created = await fixtures.indicateur(
        { publicId: ids[0], nom: 'Satisfaction 1' },
        { publicId: ids[1], nom: 'Satisfaction 2' },
        { publicId: ids[2], nom: 'Satisfaction 3' },
        { publicId: ids[3], nom: 'Satisfaction 4' },
        { publicId: ids[4], nom: 'Satisfaction 5' },
        { publicId: ids[5], nom: 'Satisfaction 6' },
        { publicId: ids[6], nom: 'Délai moyen' },
      )
      const apiKey = await fixtures.apiKey({
        permissions: ids.map((publicId) => ({
          indicateur: { publicId },
          action: IndicateurPermissionAction.READ,
        })),
      })

      const result = await runAsPrincipal(apiKey.id, () =>
        listIndicateurs({ query: { recherche: 'satisfaction', pageSize: 5 } }),
      )

      const value = result._unsafeUnwrap()
      expect(value.items.map((i) => i.id)).toEqual(ids.slice(0, 5))
      expect(value.pagination).toEqual({
        cursor: encodeSegmentCursor({ segment: 0, id: created[4]!.id }),
        hasMore: true,
      })
      expect(value.total).toBe(6)
    }),
  )

  it(
    'filtre les indicateurs par ids quand le paramètre est fourni',
    integrationTest(async () => {
      const [ind1, ind2, ind3] = testIndicateurIds(3)
      await fixtures.indicateur({ publicId: ind1 }, { publicId: ind2 }, { publicId: ind3 })
      const apiKey = await fixtures.apiKey({
        permissions: [
          { indicateur: { publicId: ind1 }, action: IndicateurPermissionAction.READ },
          { indicateur: { publicId: ind2 }, action: IndicateurPermissionAction.READ },
          { indicateur: { publicId: ind3 }, action: IndicateurPermissionAction.READ },
        ],
      })

      const result = await runAsPrincipal(apiKey.id, () =>
        listIndicateurs({ query: { ids: [ind1, ind3] } }),
      )

      const value = result._unsafeUnwrap()
      expect(value.items.map((i) => i.id).sort()).toEqual([ind1, ind3].sort())
      expect(value.total).toBe(2)
    }),
  )

  it(
    'combine le filtre ids et la recherche sur l’identifiant',
    integrationTest(async () => {
      const [prefixe, horsRecherche] = testIndicateurIds(2)
      const trouve = `${prefixe}-a`
      await fixtures.indicateur({ publicId: trouve }, { publicId: horsRecherche })

      const result = await runAsAdmin('00000000-0000-0000-0000-0000000000a1', () =>
        listIndicateurs({ query: { ids: [trouve, horsRecherche], rechercheIdentifiant: prefixe } }),
      )

      expect(result._unsafeUnwrap().items.map((i) => i.id)).toEqual([trouve])
    }),
  )

  it(
    'applique les permissions par-dessus le filtre ids (un id non autorisé est silencieusement écarté)',
    integrationTest(async () => {
      const [accessible, hidden] = testIndicateurIds(2)
      await fixtures.indicateur({ publicId: accessible }, { publicId: hidden })
      const apiKey = await fixtures.apiKey({
        permissions: [
          { indicateur: { publicId: accessible }, action: IndicateurPermissionAction.READ },
        ],
      })

      const result = await runAsPrincipal(apiKey.id, () =>
        listIndicateurs({ query: { ids: [accessible, hidden] } }),
      )

      const value = result._unsafeUnwrap()
      expect(value.items.map((i) => i.id)).toEqual([accessible])
      expect(value.total).toBe(1)
    }),
  )

  it(
    'expose referentiels triés par publicId ASC sur chaque item',
    integrationTest(async () => {
      const [accessible] = testIndicateurIds(1)
      const refListZ = testReferentielId()
      const refListM = testReferentielId()
      const indicateur = await fixtures.indicateur({ publicId: accessible })
      const [ref1, ref2] = await fixtures.referentiel(
        { publicId: refListZ },
        { publicId: refListM },
      )
      await db().indicateurReferentiel.createMany({
        data: [
          { indicateurId: indicateur.id, referentielId: ref1!.id, fonctionAgregation: 'SUM' },
          { indicateurId: indicateur.id, referentielId: ref2!.id, fonctionAgregation: 'SUM' },
        ],
      })
      const apiKey = await fixtures.apiKey({
        permissions: [
          { indicateur: { publicId: accessible }, action: IndicateurPermissionAction.READ },
        ],
      })

      const result = await runAsPrincipal(apiKey.id, () => listIndicateurs({ query: {} }))

      const referentielsTries = [
        {
          id: refListM,
          nom: 'Référentiel de test',
          fonctionAgregation: 'SUM' as const,
        },
        {
          id: refListZ,
          nom: 'Référentiel de test',
          fonctionAgregation: 'SUM' as const,
        },
      ].sort((a, b) => a.id.localeCompare(b.id))

      const value = result._unsafeUnwrap()
      expect(value.items.find((i) => i.id === accessible)?.referentiels).toEqual(referentielsTries)
    }),
  )

  describe.concurrent('trié par une sélection d’individus', () => {
    // Trois indicateurs lisibles, créés dans l'ordre A, B, C : seul B est lié au
    // référentiel de l'individu sélectionné.
    const troisIndicateurs = async () => {
      const [indA, indB, indC] = testIndicateurIds(3)
      const [refSelection, refAutre] = testReferentielIds(2)
      const deptId = testDeptId()
      await fixtures.indicateur(
        { publicId: indA, visibilite: 'PUBLIC' },
        { publicId: indB, visibilite: 'PUBLIC' },
        { publicId: indC, visibilite: 'PUBLIC' },
      )
      await fixtures.indicateurReferentiel(
        { indicateur: { publicId: indA }, referentiel: { publicId: refAutre } },
        { indicateur: { publicId: indB }, referentiel: { publicId: refSelection } },
      )
      await fixtures.individu({ publicId: deptId, referentiel: { publicId: refSelection } })
      const apiKey = await fixtures.apiKey()
      return { indA, indB, indC, deptId, apiKeyId: apiKey.id }
    }

    it(
      'met en tête les indicateurs concernés sans rien filtrer',
      integrationTest(async () => {
        const { indA, indB, indC, deptId, apiKeyId } = await troisIndicateurs()

        const result = await runAsPrincipal(apiKeyId, () =>
          listIndicateurs({ query: { individus: [deptId] } }),
        )

        const value = result._unsafeUnwrap()
        expect(value.items.map((item) => item.id)).toEqual([indB, indA, indC])
        expect(value.total).toBe(3)
      }),
    )

    it(
      'pagine à travers les indicateurs concernés puis les autres',
      integrationTest(async () => {
        const { indA, indB, indC, deptId, apiKeyId } = await troisIndicateurs()
        const readPage = async (cursor?: string) => {
          const result = await runAsPrincipal(apiKeyId, () =>
            listIndicateurs({
              query: { individus: [deptId], pageSize: 1, ...(cursor ? { cursor } : {}) },
            }),
          )
          return result._unsafeUnwrap()
        }

        const firstPage = await readPage()
        const secondPage = await readPage(firstPage.pagination.cursor!)
        const thirdPage = await readPage(secondPage.pagination.cursor!)

        expect([firstPage, secondPage, thirdPage].map((page) => page.items[0]?.id)).toEqual([
          indB,
          indA,
          indC,
        ])
        expect(thirdPage.pagination).toEqual({ cursor: null, hasMore: false })
      }),
    )

    it(
      'lève une erreur quand un individu sélectionné est inconnu',
      integrationTest(async () => {
        const apiKey = await fixtures.apiKey()

        await expect(
          runAsPrincipal(apiKey.id, () => listIndicateurs({ query: { individus: ['DEPT-99'] } })),
        ).rejects.toThrow('Individus introuvables')
      }),
    )
  })

  describe.concurrent('avec acces = attribue', () => {
    it(
      'garde un indicateur sur lequel le principal a une permission directe, même PUBLIC',
      integrationTest(async () => {
        const [prive, pub] = testIndicateurIds(2)
        await fixtures.indicateur(
          { publicId: prive, visibilite: 'PRIVE' },
          { publicId: pub, visibilite: 'PUBLIC' },
        )
        const apiKey = await fixtures.apiKey({
          permissions: [
            { indicateur: { publicId: prive }, action: IndicateurPermissionAction.WRITE_DATA },
            { indicateur: { publicId: pub }, action: IndicateurPermissionAction.READ },
          ],
        })

        const result = await runAsPrincipal(apiKey.id, () =>
          listIndicateurs({ query: { acces: 'attribue' } }),
        )

        const value = result._unsafeUnwrap()
        expect(value.items.map((i) => i.id).sort()).toEqual([prive, pub].sort())
        expect(value.total).toBe(2)
      }),
    )

    it(
      'garde un indicateur accessible via une permission sur une collection',
      integrationTest(async () => {
        const [viaCollection] = testIndicateurIds(1)
        const collection = testCollectionId()
        await fixtures.indicateur({ publicId: viaCollection, visibilite: 'PRIVE' })
        await fixtures.collection({
          publicId: collection,
          visibilite: 'PRIVE',
          indicateurs: [{ publicId: viaCollection }],
        })
        const apiKey = await fixtures.apiKey({
          collectionPermissions: [
            { collection: { publicId: collection }, action: CollectionPermissionAction.READ },
          ],
        })

        const result = await runAsPrincipal(apiKey.id, () =>
          listIndicateurs({ query: { acces: 'attribue' } }),
        )

        const value = result._unsafeUnwrap()
        expect(value.items.map((i) => i.id)).toEqual([viaCollection])
        expect(value.total).toBe(1)
      }),
    )

    it(
      "exclut un indicateur PUBLIC sur lequel le principal n'a aucune permission",
      integrationTest(async () => {
        const [attribue, pub] = testIndicateurIds(2)
        await fixtures.indicateur(
          { publicId: attribue, visibilite: 'PRIVE' },
          { publicId: pub, visibilite: 'PUBLIC' },
        )
        const apiKey = await fixtures.apiKey({
          permissions: [
            { indicateur: { publicId: attribue }, action: IndicateurPermissionAction.READ },
          ],
        })

        const result = await runAsPrincipal(apiKey.id, () =>
          listIndicateurs({ query: { acces: 'attribue' } }),
        )

        const value = result._unsafeUnwrap()
        expect(value.items.map((i) => i.id)).toEqual([attribue])
        expect(value.total).toBe(1)
      }),
    )

    it(
      'ne renvoie à un admin que les indicateurs sur lesquels il a une permission',
      integrationTest(async () => {
        const [attribue, autre] = testIndicateurIds(2)
        await fixtures.indicateur({ publicId: attribue }, { publicId: autre })
        const apiKey = await fixtures.apiKey({
          permissions: [
            { indicateur: { publicId: attribue }, action: IndicateurPermissionAction.READ },
          ],
        })

        const result = await runAsAdmin(apiKey.id, () =>
          listIndicateurs({ query: { acces: 'attribue' } }),
        )

        const value = result._unsafeUnwrap()
        expect(value.items.map((i) => i.id)).toEqual([attribue])
        expect(value.total).toBe(1)
      }),
    )
  })

  describe.concurrent('filtré par les épingles', () => {
    // Trois indicateurs publics : l'utilisateur courant épingle A, un autre utilisateur épingle B.
    const troisIndicateursEpingles = async () => {
      const [indA, indB, indC] = testIndicateurIds(3)
      await fixtures.indicateur(
        { publicId: indA, visibilite: 'PUBLIC' },
        { publicId: indB, visibilite: 'PUBLIC' },
        { publicId: indC, visibilite: 'PUBLIC' },
      )
      const utilisateur = await fixtures.utilisateur()
      const autreUtilisateur = await fixtures.utilisateur()
      await fixtures.indicateurEpingle(
        { indicateur: { publicId: indA }, utilisateur: { email: utilisateur.email } },
        { indicateur: { publicId: indB }, utilisateur: { email: autreUtilisateur.email } },
      )
      return { indA, indB, indC, utilisateurId: utilisateur.id }
    }

    it(
      'ne garde que les indicateurs épinglés par l’utilisateur courant',
      integrationTest(async () => {
        const { indA, utilisateurId } = await troisIndicateursEpingles()

        const result = await runAsUser(utilisateurId, () =>
          listIndicateurs({ query: { epingle: true } }),
        )

        const value = result._unsafeUnwrap()
        expect(value.items.map((item) => item.id)).toEqual([indA])
        expect(value.total).toBe(1)
      }),
    )

    it(
      'ne garde que les indicateurs non épinglés par l’utilisateur courant',
      integrationTest(async () => {
        const { indB, indC, utilisateurId } = await troisIndicateursEpingles()

        const result = await runAsUser(utilisateurId, () =>
          listIndicateurs({ query: { epingle: false } }),
        )

        expect(result._unsafeUnwrap().items.map((item) => item.id)).toEqual([indB, indC])
      }),
    )

    it(
      'exclut un indicateur épinglé que l’utilisateur ne peut plus lire',
      integrationTest(async () => {
        const [lisible, illisible] = testIndicateurIds(2)
        await fixtures.indicateur(
          { publicId: lisible, visibilite: 'PUBLIC' },
          { publicId: illisible, visibilite: 'PRIVE' },
        )
        const utilisateur = await fixtures.utilisateur()
        await fixtures.indicateurEpingle(
          { indicateur: { publicId: lisible }, utilisateur: { email: utilisateur.email } },
          { indicateur: { publicId: illisible }, utilisateur: { email: utilisateur.email } },
        )

        const result = await runAsUser(utilisateur.id, () =>
          listIndicateurs({ query: { epingle: true } }),
        )

        expect(result._unsafeUnwrap().items.map((item) => item.id)).toEqual([lisible])
      }),
    )

    it(
      'renvoie une liste vide à une clé API',
      integrationTest(async () => {
        await troisIndicateursEpingles()
        const apiKey = await fixtures.apiKey()

        const result = await runAsPrincipal(apiKey.id, () =>
          listIndicateurs({ query: { epingle: true } }),
        )

        expect(result._unsafeUnwrap().items).toEqual([])
      }),
    )
  })

  describe('filtre de situation', () => {
    const setupReadableIndicateurs = async () => {
      const [compromis, sansNiveau, horsPerimetre] = testIndicateurIds(3)
      const [referentielLu, autreReferentiel] = testReferentielIds(2)
      const individuId = testDeptId()
      await fixtures.indicateur(
        { publicId: compromis },
        { publicId: sansNiveau },
        { publicId: horsPerimetre },
      )
      await fixtures.individu({ publicId: individuId, referentiel: { publicId: referentielLu } })
      for (const indicateurId of [compromis, sansNiveau]) {
        await fixtures.indicateurReferentiel({
          indicateur: { publicId: indicateurId },
          referentiel: { publicId: referentielLu },
        })
      }
      await fixtures.indicateurReferentiel({
        indicateur: { publicId: horsPerimetre },
        referentiel: { publicId: autreReferentiel },
      })
      const apiKey = await fixtures.apiKey({
        permissions: [compromis, sansNiveau, horsPerimetre].map((publicId) => ({
          indicateur: { publicId },
          action: IndicateurPermissionAction.READ,
        })),
      })
      await fixtures.niveauConfiance({
        indicateur: { publicId: compromis },
        individu: { publicId: individuId },
        createdBy: apiKey.id,
        indice: 'OBJECTIF_COMPROMIS',
      })
      return { apiKey, individuId, compromis, sansNiveau, horsPerimetre }
    }

    it(
      'ne garde que les indicateurs dont la confiance est sélectionnée',
      integrationTest(async () => {
        const { apiKey, individuId, compromis } = await setupReadableIndicateurs()

        const result = await runAsPrincipal(apiKey.id, () =>
          listIndicateurs({
            query: { individus: [individuId], confiances: ['OBJECTIF_COMPROMIS'] },
          }),
        )

        const counts = await runAsPrincipal(apiKey.id, () =>
          countIndicateurSituations({ query: { individus: [individuId] } }),
        )

        const value = result._unsafeUnwrap()
        expect(value.items.map((item) => item.id)).toEqual([compromis])
        expect(value.total).toBe(counts._unsafeUnwrap().confiances.OBJECTIF_COMPROMIS)
      }),
    )

    it(
      "retire les indicateurs non lisibles dès qu'un filtre est actif",
      integrationTest(async () => {
        const { apiKey, individuId, compromis, sansNiveau } = await setupReadableIndicateurs()

        const result = await runAsPrincipal(apiKey.id, () =>
          listIndicateurs({
            query: {
              individus: [individuId],
              confiances: ['OBJECTIF_COMPROMIS', 'NON_RENSEIGNE'],
            },
          }),
        )

        expect(
          result
            ._unsafeUnwrap()
            .items.map((item) => item.id)
            .sort(),
        ).toEqual([compromis, sansNiveau].sort())
      }),
    )

    it(
      'ne garde que les indicateurs dont l’évolution est défavorable',
      integrationTest(async () => {
        const { apiKey, individuId, compromis } = await setupReadableIndicateurs()
        await fixtures.valeurAvancement(
          {
            indicateur: { publicId: compromis },
            individu: { publicId: individuId },
            date: '2026-01-01',
            valeur: 10,
          },
          {
            indicateur: { publicId: compromis },
            individu: { publicId: individuId },
            date: '2026-02-01',
            valeur: 8,
          },
        )

        const result = await runAsPrincipal(apiKey.id, () =>
          listIndicateurs({
            query: { individus: [individuId], alertes: ['EVOLUTION_DEFAVORABLE'] },
          }),
        )
        const counts = await runAsPrincipal(apiKey.id, () =>
          countIndicateurSituations({ query: { individus: [individuId] } }),
        )

        const value = result._unsafeUnwrap()
        expect(value.items.map((item) => item.id)).toEqual([compromis])
        expect(value.total).toBe(counts._unsafeUnwrap().alertes.EVOLUTION_DEFAVORABLE)
      }),
    )

    it(
      'retient l’une ou l’autre des alertes sélectionnées',
      integrationTest(async () => {
        const { apiKey, individuId, compromis, sansNiveau } = await setupReadableIndicateurs()
        // compromis n'attend pas de cible : seule son évolution défavorable le retient.
        await fixtures.indicateur(
          { publicId: compromis, cibleAttendue: false },
          { publicId: sansNiveau, cibleAttendue: true },
        )
        await fixtures.valeurAvancement(
          {
            indicateur: { publicId: compromis },
            individu: { publicId: individuId },
            date: '2026-01-01',
            valeur: 10,
          },
          {
            indicateur: { publicId: compromis },
            individu: { publicId: individuId },
            date: '2026-02-01',
            valeur: 8,
          },
        )

        const result = await runAsPrincipal(apiKey.id, () =>
          listIndicateurs({
            query: {
              individus: [individuId],
              alertes: ['EVOLUTION_DEFAVORABLE', 'CIBLE_MANQUANTE'],
            },
          }),
        )

        expect(
          result
            ._unsafeUnwrap()
            .items.map((item) => item.id)
            .sort(),
        ).toEqual([compromis, sansNiveau].sort())
      }),
    )

    it(
      'garde les indicateurs non lisibles sans filtre',
      integrationTest(async () => {
        const { apiKey, individuId, horsPerimetre } = await setupReadableIndicateurs()

        const result = await runAsPrincipal(apiKey.id, () =>
          listIndicateurs({ query: { individus: [individuId] } }),
        )

        expect(result._unsafeUnwrap().items.map((item) => item.id)).toContain(horsPerimetre)
      }),
    )
  })
})
