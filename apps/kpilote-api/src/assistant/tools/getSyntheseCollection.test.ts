import { randomUUID } from 'node:crypto'

import { describe, expect, it } from 'vitest'

import { getSyntheseCollection } from '@/assistant/tools/getSyntheseCollection'
import { Visibilite } from '@/generated/prisma/enums'
import { fixtures } from '@/test/fixtures'
import { integrationTest } from '@/test/integrationTest'
import { runToolAs } from '@/test/toolHarness'

const token = () => randomUUID().slice(0, 8)

const givenCollection = async (
  visibilite: Visibilite,
  sensSouhaite: 'HAUSSE' | 'BAISSE' = 'HAUSSE',
) => {
  const marqueur = token()
  const indicateur = await fixtures.indicateur({
    nom: `Indicateur ${marqueur}`,
    visibilite: Visibilite.PUBLIC,
    sensSouhaite,
  })
  const collection = await fixtures.collection({
    nom: `Collection ${marqueur}`,
    visibilite,
    indicateurs: [{ id: indicateur.id, publicId: indicateur.publicId }],
  })
  const { id, publicId } = await fixtures.individu({ nom: `Individu ${marqueur}` })
  return { indicateur, collection, individu: { id, publicId }, marqueur }
}

describe('get_synthese_collection', () => {
  it(
    'rend la collection, l’individu et la contribution nommée de chaque indicateur',
    integrationTest(async () => {
      const { indicateur, collection, individu, marqueur } = await givenCollection(
        Visibilite.PUBLIC,
      )

      const output = await runToolAs(
        randomUUID(),
        'get_synthese_collection',
        getSyntheseCollection,
        {
          collectionId: collection.publicId,
          individuId: individu.publicId,
        },
      )

      expect(output).toEqual(
        expect.objectContaining({
          collection: expect.objectContaining({
            id: collection.publicId,
            nom: `Collection ${marqueur}`,
          }),
          individu: { id: individu.publicId, nom: `Individu ${marqueur}` },
          contributions: [
            expect.objectContaining({
              indicateur: { id: indicateur.publicId, nom: `Indicateur ${marqueur}` },
            }),
          ],
          notFound: [],
        }),
      )
    }),
  )

  it(
    'compte un indicateur à la baisse dans le taux de la collection',
    integrationTest(async () => {
      const { indicateur, collection, individu } = await givenCollection(
        Visibilite.PUBLIC,
        'BAISSE',
      )
      // Parti de 10, à 7, visé à 6 : 75 % du chemin parcouru.
      await fixtures.valeurAvancement(
        { indicateur, individu, date: '2026-01-01', valeur: 10 },
        { indicateur, individu, date: '2026-06-01', valeur: 7 },
      )
      await fixtures.objectifIndicateurIndividu({
        indicateur,
        individu,
        dateCible: '2026-12-01',
        valeurCible: 6,
      })

      const output = await runToolAs(
        randomUUID(),
        'get_synthese_collection',
        getSyntheseCollection,
        {
          collectionId: collection.publicId,
          individuId: individu.publicId,
        },
      )

      expect(output).toEqual(
        expect.objectContaining({
          tauxProgression: 75,
          raisonSansTaux: null,
          contributions: [expect.objectContaining({ sensSouhaite: 'BAISSE', tauxProgression: 75 })],
        }),
      )
    }),
  )

  it(
    'ne détaille pas la contribution d’un indicateur que le principal ne peut pas lire',
    integrationTest(async () => {
      const marqueur = token()
      const prive = await fixtures.indicateur({
        nom: `Privé ${marqueur}`,
        visibilite: Visibilite.PRIVE,
      })
      const collection = await fixtures.collection({
        nom: `Collection ${marqueur}`,
        visibilite: Visibilite.PUBLIC,
        indicateurs: [{ id: prive.id, publicId: prive.publicId }],
      })
      const { publicId } = await fixtures.individu({ nom: `Individu ${marqueur}` })

      const output = await runToolAs(
        randomUUID(),
        'get_synthese_collection',
        getSyntheseCollection,
        {
          collectionId: collection.publicId,
          individuId: publicId,
        },
      )

      expect(output).toEqual(
        expect.objectContaining({ contributions: [], notFound: [prive.publicId] }),
      )
    }),
  )

  it(
    'rend notFound pour une collection que le principal ne peut pas lire',
    integrationTest(async () => {
      const { collection, individu } = await givenCollection(Visibilite.PRIVE)

      const output = await runToolAs(
        randomUUID(),
        'get_synthese_collection',
        getSyntheseCollection,
        {
          collectionId: collection.publicId,
          individuId: individu.publicId,
        },
      )

      expect(output).toEqual(
        expect.objectContaining({ collection: null, notFound: [collection.publicId] }),
      )
    }),
  )
})
