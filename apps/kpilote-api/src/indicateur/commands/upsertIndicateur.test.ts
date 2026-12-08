import { IndicateurPermissionAction } from '@/generated/prisma/enums'
import { type UpsertIndicateurBody } from '@pilote/kpilote-shared/indicateur'
import { describe, expect, it } from 'vitest'
import { uuidv7 } from 'uuidv7'

import { ForbiddenError } from '@/framework/errors/AppError'
import { db } from '@/framework/persistence/dbStore'
import { upsertIndicateur } from '@/indicateur/commands/upsertIndicateur'
import { fixtures } from '@/test/fixtures'
import { integrationTest } from '@/test/integrationTest'
import { testAxeId, testIndicateurId, testReferentielId } from '@/test/randomIds'
import { runAsAdmin, runAsContributor, runAsUser } from '@/test/runAsPrincipal'

const getResponsableUtilisateurIds = async (publicId: string): Promise<string[]> => {
  const indicateur = await db().indicateur.findUniqueOrThrow({
    where: { publicId },
    include: { responsables: { orderBy: { createdAt: 'asc' } } },
  })
  return indicateur.responsables.map((responsable) => responsable.utilisateurId)
}

const METADONNEES_VIDES = {
  description: null,
  methodeCalcul: null,
  sourceDonnees: null,
  sourceUrl: null,
  periodeMiseAJour: null,
  jourMiseAJour: null,
} as const

const getConfigurationsReferentiels = async (publicId: string) => {
  const indicateur = await db().indicateur.findUniqueOrThrow({
    where: { publicId },
    include: { referentiels: { include: { referentiel: true } } },
  })
  return indicateur.referentiels
    .map((configuration) => ({
      id: configuration.referentiel.publicId,
      fonctionAgregation: configuration.fonctionAgregation,
    }))
    .sort((a, b) => a.id.localeCompare(b.id))
}

const BODY_BASE = {
  nom: 'Données fiscales',
  visibilite: 'PRIVE' as const,
  sensSouhaite: 'HAUSSE' as const,
  cibleAttendue: true,
  unite: null,
  ...METADONNEES_VIDES,
  referentiels: [],
}

describe.concurrent('upsertIndicateur', () => {
  it(
    'persiste le délai de mise à disposition à la création',
    integrationTest(async () => {
      const indId = testIndicateurId()
      const apiKey = await fixtures.apiKey()

      await runAsAdmin(apiKey.id, () =>
        upsertIndicateur(indId, {
          ...BODY_BASE,
          delaiMiseADisposition: { nombre: 6, unite: 'MOIS' },
        }),
      )

      const row = await db().indicateur.findUniqueOrThrow({ where: { publicId: indId } })
      expect(row.delaiMiseADispositionNombre).toBe(6)
      expect(row.delaiMiseADispositionUnite).toBe('MOIS')
    }),
  )

  it(
    'efface le délai quand on envoie null',
    integrationTest(async () => {
      const indId = testIndicateurId()
      const apiKey = await fixtures.apiKey()

      await runAsAdmin(apiKey.id, () =>
        upsertIndicateur(indId, {
          ...BODY_BASE,
          delaiMiseADisposition: { nombre: 6, unite: 'MOIS' },
        }),
      )
      await runAsAdmin(apiKey.id, () =>
        upsertIndicateur(indId, { ...BODY_BASE, delaiMiseADisposition: null }),
      )

      const row = await db().indicateur.findUniqueOrThrow({ where: { publicId: indId } })
      expect(row.delaiMiseADispositionNombre).toBeNull()
      expect(row.delaiMiseADispositionUnite).toBeNull()
    }),
  )

  it(
    'crée un indicateur avec ses référentiels configurés et auto-grant READ+WRITE au créateur',
    integrationTest(async () => {
      const indId = testIndicateurId()
      const refCreateA = testReferentielId()
      const refCreateB = testReferentielId()
      const apiKey = await fixtures.apiKey()
      const refA = await fixtures.referentiel({ publicId: refCreateA })
      const refB = await fixtures.referentiel({ publicId: refCreateB })

      const result = await runAsAdmin(apiKey.id, () =>
        upsertIndicateur(indId, {
          nom: 'Nouvel indicateur',
          visibilite: 'PRIVE',
          sensSouhaite: 'HAUSSE',
          cibleAttendue: true,
          unite: null,
          ...METADONNEES_VIDES,
          referentiels: [
            { id: refA.publicId, fonctionAgregation: 'SUM' },
            { id: refB.publicId, fonctionAgregation: 'NONE' },
          ],
        }),
      )

      expect(result.isOk()).toBe(true)
      const configurationsTriees = [
        { id: refCreateA, fonctionAgregation: 'SUM' as const },
        { id: refCreateB, fonctionAgregation: 'NONE' as const },
      ].sort((a, b) => a.id.localeCompare(b.id))
      expect(await getConfigurationsReferentiels(indId)).toEqual(configurationsTriees)
      const grants = await db().indicateurPermission.findMany({
        where: { principalId: apiKey.id, indicateur: { publicId: indId } },
        orderBy: { action: 'asc' },
      })
      expect(grants.map((g) => g.action)).toEqual([
        IndicateurPermissionAction.READ,
        IndicateurPermissionAction.WRITE_DATA,
        IndicateurPermissionAction.WRITE_COMMENT,
      ])
    }),
  )

  it(
    'persiste la visibilité fournie à la création',
    integrationTest(async () => {
      const indId = testIndicateurId()
      const apiKey = await fixtures.apiKey()

      await runAsAdmin(apiKey.id, () =>
        upsertIndicateur(indId, {
          nom: 'I',
          visibilite: 'PUBLIC',
          sensSouhaite: 'HAUSSE',
          cibleAttendue: true,
          unite: null,
          ...METADONNEES_VIDES,
          referentiels: [],
        }),
      )

      const row = await db().indicateur.findUniqueOrThrow({ where: { publicId: indId } })
      expect(row.visibilite).toBe('PUBLIC')
    }),
  )

  it(
    "persiste l'unité fournie à la création et la met à jour",
    integrationTest(async () => {
      const indId = testIndicateurId()
      const apiKey = await fixtures.apiKey()

      await runAsAdmin(apiKey.id, () =>
        upsertIndicateur(indId, {
          nom: 'I',
          visibilite: 'PRIVE',
          sensSouhaite: 'HAUSSE',
          cibleAttendue: true,
          unite: 'POURCENTAGE',
          ...METADONNEES_VIDES,
          referentiels: [],
        }),
      )
      const apresCreation = await db().indicateur.findUniqueOrThrow({ where: { publicId: indId } })
      expect(apresCreation.unite).toBe('POURCENTAGE')

      await runAsAdmin(apiKey.id, () =>
        upsertIndicateur(indId, {
          nom: 'I',
          visibilite: 'PRIVE',
          sensSouhaite: 'HAUSSE',
          cibleAttendue: true,
          unite: 'ANNEES',
          ...METADONNEES_VIDES,
          referentiels: [],
        }),
      )
      const apresMaj = await db().indicateur.findUniqueOrThrow({ where: { publicId: indId } })
      expect(apresMaj.unite).toBe('ANNEES')

      await runAsAdmin(apiKey.id, () =>
        upsertIndicateur(indId, {
          nom: 'I',
          visibilite: 'PRIVE',
          sensSouhaite: 'HAUSSE',
          cibleAttendue: true,
          unite: null,
          ...METADONNEES_VIDES,
          referentiels: [],
        }),
      )
      const apresRemise = await db().indicateur.findUniqueOrThrow({ where: { publicId: indId } })
      expect(apresRemise.unite).toBeNull()
    }),
  )

  it(
    'persiste le sens souhaité fourni à la création et le met à jour',
    integrationTest(async () => {
      const indId = testIndicateurId()
      const apiKey = await fixtures.apiKey()

      await runAsAdmin(apiKey.id, () =>
        upsertIndicateur(indId, { ...BODY_BASE, sensSouhaite: 'BAISSE' }),
      )
      const apresCreation = await db().indicateur.findUniqueOrThrow({ where: { publicId: indId } })
      expect(apresCreation.sensSouhaite).toBe('BAISSE')

      await runAsAdmin(apiKey.id, () =>
        upsertIndicateur(indId, { ...BODY_BASE, sensSouhaite: 'HAUSSE' }),
      )
      const apresMaj = await db().indicateur.findUniqueOrThrow({ where: { publicId: indId } })
      expect(apresMaj.sensSouhaite).toBe('HAUSSE')
    }),
  )

  it(
    'persiste la cible attendue fournie à la création et la met à jour, sans toucher aux objectifs',
    integrationTest(async () => {
      const indId = testIndicateurId()
      const apiKey = await fixtures.apiKey()

      await runAsAdmin(apiKey.id, () =>
        upsertIndicateur(indId, { ...BODY_BASE, cibleAttendue: false }),
      )
      const apresCreation = await db().indicateur.findUniqueOrThrow({ where: { publicId: indId } })
      expect(apresCreation.cibleAttendue).toBe(false)
      await fixtures.objectifIndicateurIndividu({ indicateur: { publicId: indId }, individu: {} })

      await runAsAdmin(apiKey.id, () =>
        upsertIndicateur(indId, { ...BODY_BASE, cibleAttendue: true }),
      )
      const apresMaj = await db().indicateur.findUniqueOrThrow({ where: { publicId: indId } })
      expect(apresMaj.cibleAttendue).toBe(true)
      expect(
        await db().objectifIndicateurIndividu.count({ where: { indicateurId: apresMaj.id } }),
      ).toBe(1)
    }),
  )

  it(
    'persiste les métadonnées (description, méthode, sources, période/jour) à la création et à la mise à jour',
    integrationTest(async () => {
      const indId = testIndicateurId()
      const apiKey = await fixtures.apiKey()

      await runAsAdmin(apiKey.id, () =>
        upsertIndicateur(indId, {
          nom: 'I',
          visibilite: 'PRIVE',
          sensSouhaite: 'HAUSSE',
          cibleAttendue: true,
          unite: null,
          description: 'Description initiale',
          methodeCalcul: 'Moyenne',
          sourceDonnees: 'INSEE',
          sourceUrl: 'https://insee.fr',
          periodeMiseAJour: 'MENSUELLE',
          jourMiseAJour: 5,
          referentiels: [],
        }),
      )

      const apresCreation = await db().indicateur.findUniqueOrThrow({ where: { publicId: indId } })
      expect(apresCreation.description).toBe('Description initiale')
      expect(apresCreation.methodeCalcul).toBe('Moyenne')
      expect(apresCreation.sourceDonnees).toBe('INSEE')
      expect(apresCreation.sourceUrl).toBe('https://insee.fr')
      expect(apresCreation.periodeMiseAJour).toBe('MENSUELLE')
      expect(apresCreation.jourMiseAJour).toBe(5)

      await runAsAdmin(apiKey.id, () =>
        upsertIndicateur(indId, {
          nom: 'I',
          visibilite: 'PRIVE',
          sensSouhaite: 'HAUSSE',
          cibleAttendue: true,
          unite: null,
          description: null,
          methodeCalcul: null,
          sourceDonnees: null,
          sourceUrl: null,
          periodeMiseAJour: 'ANNUELLE',
          jourMiseAJour: null,
          referentiels: [],
        }),
      )

      const apresMaj = await db().indicateur.findUniqueOrThrow({ where: { publicId: indId } })
      expect(apresMaj.description).toBeNull()
      expect(apresMaj.methodeCalcul).toBeNull()
      expect(apresMaj.sourceDonnees).toBeNull()
      expect(apresMaj.sourceUrl).toBeNull()
      expect(apresMaj.periodeMiseAJour).toBe('ANNUELLE')
      expect(apresMaj.jourMiseAJour).toBeNull()
    }),
  )

  it(
    "permet à un principal disposant de WRITE de modifier la visibilité d'un indicateur existant",
    integrationTest(async () => {
      const indId = testIndicateurId()
      await fixtures.indicateur({ publicId: indId, visibilite: 'PRIVE' })
      const apiKey = await fixtures.apiKey({
        permissions: [
          { indicateur: { publicId: indId }, action: IndicateurPermissionAction.WRITE_DATA },
        ],
      })

      await runAsAdmin(apiKey.id, () =>
        upsertIndicateur(indId, {
          nom: 'I',
          visibilite: 'PUBLIC',
          sensSouhaite: 'HAUSSE',
          cibleAttendue: true,
          unite: null,
          ...METADONNEES_VIDES,
          referentiels: [],
        }),
      )

      const row = await db().indicateur.findUniqueOrThrow({ where: { publicId: indId } })
      expect(row.visibilite).toBe('PUBLIC')
    }),
  )

  it(
    "remplace l'ensemble des configurations à chaque mise à jour (ajout + suppression)",
    integrationTest(async () => {
      const indId = testIndicateurId()
      const refReplaceA = testReferentielId()
      const refReplaceB = testReferentielId()
      const refReplaceC = testReferentielId()
      await fixtures.referentiel(
        { publicId: refReplaceA },
        { publicId: refReplaceB },
        { publicId: refReplaceC },
      )
      const apiKey = await fixtures.apiKey()
      await runAsAdmin(apiKey.id, () =>
        upsertIndicateur(indId, {
          nom: 'I',
          visibilite: 'PRIVE',
          sensSouhaite: 'HAUSSE',
          cibleAttendue: true,
          unite: null,
          ...METADONNEES_VIDES,
          referentiels: [
            { id: refReplaceA, fonctionAgregation: 'SUM' },
            { id: refReplaceB, fonctionAgregation: 'SUM' },
          ],
        }),
      )

      await runAsAdmin(apiKey.id, () =>
        upsertIndicateur(indId, {
          nom: 'I',
          visibilite: 'PRIVE',
          sensSouhaite: 'HAUSSE',
          cibleAttendue: true,
          unite: null,
          ...METADONNEES_VIDES,
          referentiels: [
            { id: refReplaceB, fonctionAgregation: 'SUM' },
            { id: refReplaceC, fonctionAgregation: 'SUM' },
          ],
        }),
      )

      const configurationsTriees = [
        { id: refReplaceB, fonctionAgregation: 'SUM' as const },
        { id: refReplaceC, fonctionAgregation: 'SUM' as const },
      ].sort((a, b) => a.id.localeCompare(b.id))
      expect(await getConfigurationsReferentiels(indId)).toEqual(configurationsTriees)
    }),
  )

  it(
    'accepte un tableau vide (supprime toutes les configurations)',
    integrationTest(async () => {
      const indId = testIndicateurId()
      const refEmptyA = testReferentielId()
      await fixtures.referentiel({ publicId: refEmptyA })
      const apiKey = await fixtures.apiKey()
      await runAsAdmin(apiKey.id, () =>
        upsertIndicateur(indId, {
          nom: 'I',
          visibilite: 'PRIVE',
          sensSouhaite: 'HAUSSE',
          cibleAttendue: true,
          unite: null,
          ...METADONNEES_VIDES,
          referentiels: [{ id: refEmptyA, fonctionAgregation: 'SUM' }],
        }),
      )

      await runAsAdmin(apiKey.id, () =>
        upsertIndicateur(indId, {
          nom: 'I',
          visibilite: 'PRIVE',
          sensSouhaite: 'HAUSSE',
          cibleAttendue: true,
          unite: null,
          ...METADONNEES_VIDES,
          referentiels: [],
        }),
      )

      expect(await getConfigurationsReferentiels(indId)).toEqual([])
    }),
  )

  it(
    'dédoublonne silencieusement les id en double',
    integrationTest(async () => {
      const indId = testIndicateurId()
      const refDedupA = testReferentielId()
      await fixtures.referentiel({ publicId: refDedupA })
      const apiKey = await fixtures.apiKey()

      const result = await runAsAdmin(apiKey.id, () =>
        upsertIndicateur(indId, {
          nom: 'I',
          visibilite: 'PRIVE',
          sensSouhaite: 'HAUSSE',
          cibleAttendue: true,
          unite: null,
          ...METADONNEES_VIDES,
          referentiels: [
            { id: refDedupA, fonctionAgregation: 'SUM' },
            { id: refDedupA, fonctionAgregation: 'SUM' },
          ],
        }),
      )

      expect(result.isOk()).toBe(true)
      expect(await getConfigurationsReferentiels(indId)).toEqual([
        { id: refDedupA, fonctionAgregation: 'SUM' },
      ])
    }),
  )

  it(
    'refuse un référentiel inconnu, avec la liste des IDs manquants',
    integrationTest(async () => {
      const indId = testIndicateurId()
      const refKnownA = testReferentielId()
      const refUnknownX = testReferentielId()
      const refUnknownY = testReferentielId()
      await fixtures.referentiel({ publicId: refKnownA })
      const apiKey = await fixtures.apiKey()

      const result = await runAsAdmin(apiKey.id, () =>
        upsertIndicateur(indId, {
          nom: 'I',
          visibilite: 'PRIVE',
          sensSouhaite: 'HAUSSE',
          cibleAttendue: true,
          unite: null,
          ...METADONNEES_VIDES,
          referentiels: [
            { id: refKnownA, fonctionAgregation: 'SUM' },
            { id: refUnknownX, fonctionAgregation: 'SUM' },
            { id: refUnknownY, fonctionAgregation: 'SUM' },
          ],
        }),
      )
      expect(result._unsafeUnwrapErr()).toEqual({
        type: 'REFERENTIELS_INCONNUS',
        referentiels: [refUnknownX, refUnknownY].sort(),
      })

      const created = await db().indicateur.findUnique({ where: { publicId: indId } })
      expect(created).toBeNull()
    }),
  )

  it(
    "rejette la mise à jour quand le principal n'a pas la permission WRITE",
    integrationTest(async () => {
      const indId = testIndicateurId()
      await fixtures.indicateur({ publicId: indId, nom: 'Ancien' })
      const apiKey = await fixtures.apiKey({
        permissions: [{ indicateur: { publicId: indId }, action: IndicateurPermissionAction.READ }],
      })

      await expect(
        runAsAdmin(apiKey.id, () =>
          upsertIndicateur(indId, {
            nom: 'X',
            visibilite: 'PRIVE',
            sensSouhaite: 'HAUSSE',
            cibleAttendue: true,
            unite: null,
            ...METADONNEES_VIDES,
            referentiels: [],
          }),
        ),
      ).rejects.toThrow(/permission/i)
    }),
  )

  it(
    'met à jour la fonctionAgregation pour une configuration existante',
    integrationTest(async () => {
      const indId = testIndicateurId()
      const refUpdateA = testReferentielId()
      await fixtures.referentiel({ publicId: refUpdateA })
      const apiKey = await fixtures.apiKey()

      await runAsAdmin(apiKey.id, () =>
        upsertIndicateur(indId, {
          nom: 'I',
          visibilite: 'PRIVE',
          sensSouhaite: 'HAUSSE',
          cibleAttendue: true,
          unite: null,
          ...METADONNEES_VIDES,
          referentiels: [{ id: refUpdateA, fonctionAgregation: 'SUM' }],
        }),
      )

      await runAsAdmin(apiKey.id, () =>
        upsertIndicateur(indId, {
          nom: 'I',
          visibilite: 'PRIVE',
          sensSouhaite: 'HAUSSE',
          cibleAttendue: true,
          unite: null,
          ...METADONNEES_VIDES,
          referentiels: [{ id: refUpdateA, fonctionAgregation: 'NONE' }],
        }),
      )

      expect(await getConfigurationsReferentiels(indId)).toEqual([
        { id: refUpdateA, fonctionAgregation: 'NONE' },
      ])
    }),
  )

  it(
    "dédoublonne sur id : en cas de fonctions différentes, la dernière l'emporte",
    integrationTest(async () => {
      const indId = testIndicateurId()
      const refDedupFn = testReferentielId()
      await fixtures.referentiel({ publicId: refDedupFn })
      const apiKey = await fixtures.apiKey()

      const result = await runAsAdmin(apiKey.id, () =>
        upsertIndicateur(indId, {
          nom: 'I',
          visibilite: 'PRIVE',
          sensSouhaite: 'HAUSSE',
          cibleAttendue: true,
          unite: null,
          ...METADONNEES_VIDES,
          referentiels: [
            { id: refDedupFn, fonctionAgregation: 'SUM' },
            { id: refDedupFn, fonctionAgregation: 'NONE' },
          ],
        }),
      )

      expect(result.isOk()).toBe(true)
      expect(await getConfigurationsReferentiels(indId)).toEqual([
        { id: refDedupFn, fonctionAgregation: 'NONE' },
      ])
    }),
  )

  it(
    'assigne des responsables à la création',
    integrationTest(async () => {
      const indId = testIndicateurId()
      const apiKey = await fixtures.apiKey()
      const userA = await fixtures.utilisateur({ email: `a-${indId}@example.com` })
      const userB = await fixtures.utilisateur({ email: `b-${indId}@example.com` })

      await runAsAdmin(apiKey.id, () =>
        upsertIndicateur(indId, { ...BODY_BASE, responsables: [userA.id, userB.id] }),
      )

      const ids = await getResponsableUtilisateurIds(indId)
      expect(new Set(ids)).toEqual(new Set([userA.id, userB.id]))
    }),
  )

  it(
    'remplace intégralement la liste des responsables (replace-all)',
    integrationTest(async () => {
      const indId = testIndicateurId()
      const apiKey = await fixtures.apiKey()
      const userA = await fixtures.utilisateur({ email: `a-${indId}@example.com` })
      const userB = await fixtures.utilisateur({ email: `b-${indId}@example.com` })
      const userC = await fixtures.utilisateur({ email: `c-${indId}@example.com` })

      await runAsAdmin(apiKey.id, () =>
        upsertIndicateur(indId, { ...BODY_BASE, responsables: [userA.id, userB.id] }),
      )
      await runAsAdmin(apiKey.id, () =>
        upsertIndicateur(indId, { ...BODY_BASE, responsables: [userB.id, userC.id] }),
      )

      const ids = await getResponsableUtilisateurIds(indId)
      expect(new Set(ids)).toEqual(new Set([userB.id, userC.id]))
    }),
  )

  it(
    'laisse les responsables inchangés quand le champ est absent',
    integrationTest(async () => {
      const indId = testIndicateurId()
      const apiKey = await fixtures.apiKey()
      const userA = await fixtures.utilisateur({ email: `a-${indId}@example.com` })

      await runAsAdmin(apiKey.id, () =>
        upsertIndicateur(indId, { ...BODY_BASE, responsables: [userA.id] }),
      )
      // Pas de clé `responsables` → ne pas toucher.
      await runAsAdmin(apiKey.id, () => upsertIndicateur(indId, { ...BODY_BASE, nom: 'Renommé' }))

      const ids = await getResponsableUtilisateurIds(indId)
      expect(ids).toEqual([userA.id])
    }),
  )

  it(
    'vide les responsables quand le champ vaut []',
    integrationTest(async () => {
      const indId = testIndicateurId()
      const apiKey = await fixtures.apiKey()
      const userA = await fixtures.utilisateur({ email: `a-${indId}@example.com` })

      await runAsAdmin(apiKey.id, () =>
        upsertIndicateur(indId, { ...BODY_BASE, responsables: [userA.id] }),
      )
      await runAsAdmin(apiKey.id, () => upsertIndicateur(indId, { ...BODY_BASE, responsables: [] }))

      const ids = await getResponsableUtilisateurIds(indId)
      expect(ids).toEqual([])
    }),
  )

  it(
    'déduplique les responsables en doublon',
    integrationTest(async () => {
      const indId = testIndicateurId()
      const apiKey = await fixtures.apiKey()
      const userA = await fixtures.utilisateur({ email: `a-${indId}@example.com` })

      await runAsAdmin(apiKey.id, () =>
        upsertIndicateur(indId, { ...BODY_BASE, responsables: [userA.id, userA.id] }),
      )

      const ids = await getResponsableUtilisateurIds(indId)
      expect(ids).toEqual([userA.id])
    }),
  )

  it(
    'refuse un utilisateur inconnu (aucun indicateur créé)',
    integrationTest(async () => {
      const indId = testIndicateurId()
      const apiKey = await fixtures.apiKey()
      const inconnu = uuidv7()

      const result = await runAsAdmin(apiKey.id, () =>
        upsertIndicateur(indId, { ...BODY_BASE, responsables: [inconnu] }),
      )
      expect(result._unsafeUnwrapErr()).toEqual({
        type: 'UTILISATEURS_INCONNUS',
        utilisateurs: [inconnu],
      })

      const created = await db().indicateur.findUnique({ where: { publicId: indId } })
      expect(created).toBeNull()
    }),
  )

  it(
    "préserve le createdAt des responsables conservés lors d'un remplacement",
    integrationTest(async () => {
      const indId = testIndicateurId()
      const apiKey = await fixtures.apiKey()
      const userA = await fixtures.utilisateur({ email: `keep-a-${indId}@example.com` })
      const userB = await fixtures.utilisateur({ email: `keep-b-${indId}@example.com` })

      await runAsAdmin(apiKey.id, () =>
        upsertIndicateur(indId, { ...BODY_BASE, responsables: [userA.id] }),
      )
      const avant = await db().indicateurResponsable.findFirstOrThrow({
        where: { utilisateurId: userA.id, indicateur: { publicId: indId } },
      })

      await runAsAdmin(apiKey.id, () =>
        upsertIndicateur(indId, { ...BODY_BASE, responsables: [userA.id, userB.id] }),
      )
      const apres = await db().indicateurResponsable.findFirstOrThrow({
        where: { utilisateurId: userA.id, indicateur: { publicId: indId } },
      })

      expect(apres.createdAt).toEqual(avant.createdAt)
      // userA (inséré en 1er, createdAt préservé) précède userB (inséré ensuite).
      const ids = await getResponsableUtilisateurIds(indId)
      expect(ids).toEqual([userA.id, userB.id])
    }),
  )
})

describe.concurrent('upsertIndicateur — garde ADMIN', () => {
  const body = {
    nom: 'Nouveau nom',
    visibilite: 'PRIVE' as const,
    sensSouhaite: 'HAUSSE' as const,
    cibleAttendue: true,
    unite: null,
    ...METADONNEES_VIDES,
    referentiels: [],
  }

  it(
    'refuse une clé CONTRIBUTOR (403)',
    integrationTest(async () => {
      const indId = testIndicateurId()
      const apiKey = await fixtures.apiKey({
        permissions: [
          { indicateur: { publicId: indId }, action: IndicateurPermissionAction.WRITE_DATA },
        ],
      })

      await expect(
        runAsContributor(apiKey.id, () => upsertIndicateur(indId, body)),
      ).rejects.toBeInstanceOf(ForbiddenError)
    }),
  )

  it(
    'autorise une clé ADMIN à créer un indicateur',
    integrationTest(async () => {
      const indId = testIndicateurId()
      const apiKey = await fixtures.apiKey()

      const result = await runAsAdmin(apiKey.id, () => upsertIndicateur(indId, body))

      expect(result.isOk()).toBe(true)
      const row = await db().indicateur.findUnique({ where: { publicId: indId } })
      expect(row?.nom).toBe('Nouveau nom')
    }),
  )

  it(
    'autorise un utilisateur OIDC à créer un indicateur',
    integrationTest(async () => {
      const indId = testIndicateurId()
      const utilisateur = await fixtures.utilisateur()

      const result = await runAsUser(utilisateur.id, () => upsertIndicateur(indId, body))

      expect(result.isOk()).toBe(true)
    }),
  )
})

describe.concurrent('upsertIndicateur — axes', () => {
  const axesDe = async (publicId: string) => {
    const declarations = await db().indicateurAxe.findMany({
      where: { indicateur: { publicId } },
      include: { axe: true },
      orderBy: { ordre: 'asc' },
    })
    return declarations.map(({ ordre, fonction, axe }) => ({ id: axe.publicId, ordre, fonction }))
  }

  // Indicateur créé par la clé, sans axe, et deux axes disponibles.
  const contexte = async () => {
    const indId = testIndicateurId()
    const apiKey = await fixtures.apiKey()
    const operateur = await fixtures.axe({ publicId: testAxeId(), nom: 'Opérateur' })
    const fraude = await fixtures.axe({ publicId: testAxeId(), nom: 'Type de fraude' })
    await runAsAdmin(apiKey.id, () => upsertIndicateur(indId, BODY_BASE))
    const upsert = (body: Partial<UpsertIndicateurBody>) =>
      runAsAdmin(apiKey.id, () => upsertIndicateur(indId, { ...BODY_BASE, ...body }))
    return { indId, operateur, fraude, upsert }
  }

  it(
    'déclare les axes dans l’ordre du tableau, à partir de 1',
    integrationTest(async () => {
      const { indId, operateur, fraude, upsert } = await contexte()

      const result = await upsert({
        axes: [
          { id: fraude.publicId, fonction: 'SUM' },
          { id: operateur.publicId, fonction: 'AVG' },
        ],
      })

      expect(result.isOk()).toBe(true)
      expect(await axesDe(indId)).toEqual([
        { id: fraude.publicId, ordre: 1, fonction: 'SUM' },
        { id: operateur.publicId, ordre: 2, fonction: 'AVG' },
      ])
    }),
  )

  it(
    'déclare les axes dès la création de l’indicateur',
    integrationTest(async () => {
      const indId = testIndicateurId()
      const apiKey = await fixtures.apiKey()
      const operateur = await fixtures.axe({ publicId: testAxeId() })

      await runAsAdmin(apiKey.id, () =>
        upsertIndicateur(indId, {
          ...BODY_BASE,
          axes: [{ id: operateur.publicId, fonction: 'AVG' }],
        }),
      )

      expect(await axesDe(indId)).toEqual([{ id: operateur.publicId, ordre: 1, fonction: 'AVG' }])
    }),
  )

  it(
    'laisse les axes inchangés quand le champ est absent',
    integrationTest(async () => {
      const { indId, operateur, upsert } = await contexte()
      await upsert({ axes: [{ id: operateur.publicId, fonction: 'SUM' }] })

      await upsert({ nom: 'Renommé' })

      expect(await axesDe(indId)).toEqual([{ id: operateur.publicId, ordre: 1, fonction: 'SUM' }])
    }),
  )

  it(
    'retire tous les axes avec `axes: []`',
    integrationTest(async () => {
      const { indId, operateur, upsert } = await contexte()
      await upsert({ axes: [{ id: operateur.publicId, fonction: 'SUM' }] })

      await upsert({ axes: [] })

      expect(await axesDe(indId)).toEqual([])
    }),
  )

  it(
    'permet de changer l’ordre et la fonction quand l’indicateur a des valeurs',
    integrationTest(async () => {
      const { indId, operateur, fraude, upsert } = await contexte()
      await upsert({
        axes: [
          { id: operateur.publicId, fonction: 'SUM' },
          { id: fraude.publicId, fonction: 'SUM' },
        ],
      })
      await fixtures.valeurAvancement({ indicateur: { publicId: indId }, individu: {} })

      await upsert({
        axes: [
          { id: fraude.publicId, fonction: 'AVG' },
          { id: operateur.publicId, fonction: 'SUM' },
        ],
      })

      expect(await axesDe(indId)).toEqual([
        { id: fraude.publicId, ordre: 1, fonction: 'AVG' },
        { id: operateur.publicId, ordre: 2, fonction: 'SUM' },
      ])
    }),
  )

  it(
    'refuse d’ajouter un axe quand l’indicateur a des valeurs',
    integrationTest(async () => {
      const { indId, operateur, fraude, upsert } = await contexte()
      await upsert({ axes: [{ id: operateur.publicId, fonction: 'SUM' }] })
      await fixtures.valeurAvancement({ indicateur: { publicId: indId }, individu: {} })

      const result = await upsert({
        axes: [
          { id: operateur.publicId, fonction: 'SUM' },
          { id: fraude.publicId, fonction: 'SUM' },
        ],
      })
      expect(result._unsafeUnwrapErr()).toEqual({ type: 'AXES_VERROUILLES', nombreValeurs: 1 })
      expect(await axesDe(indId)).toEqual([{ id: operateur.publicId, ordre: 1, fonction: 'SUM' }])
    }),
  )

  it(
    'refuse de retirer un axe quand l’indicateur a des valeurs',
    integrationTest(async () => {
      const { indId, operateur, upsert } = await contexte()
      await upsert({ axes: [{ id: operateur.publicId, fonction: 'SUM' }] })
      await fixtures.valeurAvancement({ indicateur: { publicId: indId }, individu: {} })

      const result = await upsert({ axes: [] })
      expect(result._unsafeUnwrapErr()).toEqual({ type: 'AXES_VERROUILLES', nombreValeurs: 1 })
      expect(await axesDe(indId)).toEqual([{ id: operateur.publicId, ordre: 1, fonction: 'SUM' }])
    }),
  )

  it(
    'refuse un axe inconnu (aucun indicateur créé)',
    integrationTest(async () => {
      const indId = testIndicateurId()
      const apiKey = await fixtures.apiKey()
      const operateur = await fixtures.axe({ publicId: testAxeId() })
      const inconnu = testAxeId()

      const result = await runAsAdmin(apiKey.id, () =>
        upsertIndicateur(indId, {
          ...BODY_BASE,
          axes: [
            { id: inconnu, fonction: 'SUM' },
            { id: operateur.publicId, fonction: 'SUM' },
          ],
        }),
      )
      expect(result._unsafeUnwrapErr()).toEqual({ type: 'AXES_INCONNUS', axes: [inconnu] })
      expect(await db().indicateur.findUnique({ where: { publicId: indId } })).toBeNull()
    }),
  )
})
