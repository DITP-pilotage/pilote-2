import { type IndiceConfiance } from '@pilote/kpilote-shared/niveauConfiance'
import { describe, expect, it } from 'vitest'

import { creerIndicateurIndividuCommentaire } from '@/indicateur/commands/creerIndicateurIndividuCommentaire'
import { IndicateurPermissionAction } from '@/generated/prisma/enums'
import { creerNiveauConfiance } from '@/niveauConfiance/commands/creerNiveauConfiance'
import { listDerniersNiveauxConfianceForIndicateur } from '@/niveauConfiance/queries/listDerniersNiveauxConfianceForIndicateur'
import { fixtures } from '@/test/fixtures'
import { integrationTest } from '@/test/integrationTest'
import { testIndicateurId, testReferentielIds, testRegIds } from '@/test/randomIds'
import { runAsPrincipal } from '@/test/runAsPrincipal'

const createCommentaireConfiance = async ({
  apiKeyId,
  indicateurId,
  individuId,
  indice,
}: {
  apiKeyId: string
  indicateurId: string
  individuId: string
  indice: IndiceConfiance
}): Promise<void> => {
  const commentaire = await runAsPrincipal(apiKeyId, () =>
    creerIndicateurIndividuCommentaire({
      params: { indicateurId, individuId },
      body: { type: 'CONFIANCE', contenu: '', statut: 'PUBLIE' },
    }),
  )
  const commentaireId = commentaire._unsafeUnwrap().id
  await runAsPrincipal(apiKeyId, () => creerNiveauConfiance({ commentaireId, indice }))
}

const apiKeyWithWriteComment = (indicateurId: string) =>
  fixtures.apiKey({
    permissions: [
      { indicateur: { publicId: indicateurId }, action: IndicateurPermissionAction.WRITE_COMMENT },
    ],
  })

describe.concurrent('listDerniersNiveauxConfianceForIndicateur', () => {
  it(
    'renvoie le dernier niveau de chaque individu du référentiel, sans les individus non renseignés',
    integrationTest(async () => {
      const indicateurId = testIndicateurId()
      const [referentielId] = testReferentielIds(1)
      const [bretagne, normandie, occitanie] = testRegIds(3)
      await fixtures.indicateur({ publicId: indicateurId, nom: 'T', visibilite: 'PUBLIC' })
      await fixtures.indicateurReferentiel({
        indicateur: { publicId: indicateurId },
        referentiel: { publicId: referentielId, nom: 'Régions' },
      })
      await fixtures.individu(
        { publicId: bretagne, referentiel: { publicId: referentielId } },
        { publicId: normandie, referentiel: { publicId: referentielId } },
        { publicId: occitanie, referentiel: { publicId: referentielId } },
      )
      const apiKey = await apiKeyWithWriteComment(indicateurId)
      const params = { apiKeyId: apiKey.id, indicateurId }
      await createCommentaireConfiance({
        ...params,
        individuId: bretagne,
        indice: 'OBJECTIF_COMPROMIS',
      })
      await createCommentaireConfiance({
        ...params,
        individuId: bretagne,
        indice: 'OBJECTIF_ATTEIGNABLE',
      })
      await createCommentaireConfiance({
        ...params,
        individuId: normandie,
        indice: 'OBJECTIF_SECURISE',
      })

      const result = await runAsPrincipal(apiKey.id, () =>
        listDerniersNiveauxConfianceForIndicateur({
          indicateurPublicId: indicateurId,
          query: { referentiel: referentielId },
        }),
      )

      expect(result._unsafeUnwrap().items).toEqual(
        expect.arrayContaining([
          { individu: bretagne, indice: 'OBJECTIF_ATTEIGNABLE' },
          { individu: normandie, indice: 'OBJECTIF_SECURISE' },
        ]),
      )
      expect(result._unsafeUnwrap().items).toHaveLength(2)
    }),
  )

  it(
    "ignore les individus d'un autre référentiel",
    integrationTest(async () => {
      const indicateurId = testIndicateurId()
      const [regions, autres] = testReferentielIds(2)
      const [bretagne, ailleurs] = testRegIds(2)
      await fixtures.indicateur({ publicId: indicateurId, nom: 'T', visibilite: 'PUBLIC' })
      await fixtures.indicateurReferentiel(
        { indicateur: { publicId: indicateurId }, referentiel: { publicId: regions, nom: 'R' } },
        { indicateur: { publicId: indicateurId }, referentiel: { publicId: autres, nom: 'A' } },
      )
      await fixtures.individu(
        { publicId: bretagne, referentiel: { publicId: regions } },
        { publicId: ailleurs, referentiel: { publicId: autres } },
      )
      const apiKey = await apiKeyWithWriteComment(indicateurId)
      await createCommentaireConfiance({
        apiKeyId: apiKey.id,
        indicateurId,
        individuId: ailleurs,
        indice: 'APPUIS_NECESSAIRE',
      })

      const result = await runAsPrincipal(apiKey.id, () =>
        listDerniersNiveauxConfianceForIndicateur({
          indicateurPublicId: indicateurId,
          query: { referentiel: regions },
        }),
      )

      expect(result._unsafeUnwrap()).toEqual({ items: [] })
    }),
  )

  it(
    'rejette un indicateur non lisible',
    integrationTest(async () => {
      const indicateurId = testIndicateurId()
      const [referentielId] = testReferentielIds(1)
      await fixtures.indicateur({ publicId: indicateurId, nom: 'T', visibilite: 'PRIVE' })
      await fixtures.indicateurReferentiel({
        indicateur: { publicId: indicateurId },
        referentiel: { publicId: referentielId, nom: 'Régions' },
      })
      const apiKey = await fixtures.apiKey({ permissions: [] })

      await expect(
        runAsPrincipal(apiKey.id, () =>
          listDerniersNiveauxConfianceForIndicateur({
            indicateurPublicId: indicateurId,
            query: { referentiel: referentielId },
          }),
        ),
      ).rejects.toThrow()
    }),
  )
})
