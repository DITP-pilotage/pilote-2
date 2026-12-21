import { type ResultAsync } from 'neverthrow'
import { describe, expect, it, vi } from 'vitest'

// En premier : la route charge `@hono/zod-openapi`, qui doit étendre Zod avant
// l'évaluation des schémas partagés (sinon ils n'ont pas `.openapi`).
import { valeurAvancementRoutes } from '@/valeurAvancement/routes'
import { validationErrorApiModelSchema } from '@pilote/kpilote-shared/error'
import {
  batchInvalidErrorDetailsApiModelSchema,
  MAX_COMBINAISONS_PAR_LECTURE,
  upsertValeursAvancementBatchResultApiModelSchema,
} from '@pilote/kpilote-shared/valeurAvancement'

import { db } from '@/framework/persistence/dbStore'
import { IndicateurPermissionAction } from '@/generated/prisma/enums'
import { buildTestApp } from '@/test/buildTestApp'
import { fixtures } from '@/test/fixtures'
import { integrationTest } from '@/test/integrationTest'
import {
  testApiKeyRawKey,
  testAxeId,
  testCollectionNumericId,
  testDeptIds,
  testModaliteId,
  testReferentielId,
} from '@/test/randomIds'

// La route ouvre sa propre transaction (`withTransaction`), qui ne verrait pas les
// fixtures de la transaction de test : ici elle rejoint la transaction courante
// (celle d'`integrationTest`, annulée en fin de test). Hors contexte de base
// (`integrationTest` lui-même), on garde le comportement d'origine.
vi.mock('@/framework/persistence/withTransaction', async (importOriginal) => {
  const original = await importOriginal<typeof import('@/framework/persistence/withTransaction')>()
  const { db } = await import('@/framework/persistence/dbStore')
  return {
    ...original,
    withTransaction: <T, E>(fn: () => ResultAsync<T, E>): ResultAsync<T, E> => {
      try {
        db()
      } catch {
        return original.withTransaction(fn)
      }
      return fn()
    },
  }
})

const buildApp = () => buildTestApp(valeurAvancementRoutes)

// `indicateurPublicIdSchema` exige `IND-<chiffres>`.
const indicateurId = () => `IND-${testCollectionNumericId().slice('COL-'.length)}`

const putBatch = ({
  indicateur,
  rawKey,
  body,
}: {
  indicateur: string
  rawKey: string
  body: unknown
}) =>
  buildApp().request(`/indicateurs/${indicateur}/valeurs:batch`, {
    method: 'PUT',
    headers: { Authorization: `Bearer ${rawKey}`, 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
  })

const indicateurAvecDeuxDepartements = async () => {
  const indicateur = indicateurId()
  const referentiel = testReferentielId().toUpperCase()
  const [dept1, dept2] = testDeptIds(2)
  await fixtures.indicateurReferentiel({
    indicateur: { publicId: indicateur },
    referentiel: { publicId: referentiel },
    fonctionAgregation: 'NONE',
  })
  await fixtures.individu(
    { publicId: dept1, referentiel: { publicId: referentiel } },
    { publicId: dept2, referentiel: { publicId: referentiel } },
  )
  const rawKey = testApiKeyRawKey()
  await fixtures.apiKey({
    rawKey,
    permissions: [
      { indicateur: { publicId: indicateur }, action: IndicateurPermissionAction.READ },
      { indicateur: { publicId: indicateur }, action: IndicateurPermissionAction.WRITE_DATA },
    ],
  })
  return { indicateur, dept1, dept2, rawKey }
}

const compterValeurs = async ({ indicateur }: { indicateur: string }) =>
  db().valeurAvancement.count({ where: { indicateur: { publicId: indicateur } } })

// Contrat lu par l'import de la webapp (`kpilote-webapp/src/api/valeursImport.ts`) :
// compteurs en 200 ; en 400, `details.errors` (BATCH_INVALID) ou `details.issues`
// (VALIDATION_ERROR), traduits ligne par ligne par `traduireErreursBatch`.
describe.concurrent('PUT /indicateurs/{id}/valeurs:batch — contrat de l’import webapp', () => {
  it(
    'compte les créations puis les mises à jour',
    integrationTest(async () => {
      const { indicateur, dept1, dept2, rawKey } = await indicateurAvecDeuxDepartements()

      const premier = await putBatch({
        indicateur,
        rawKey,
        body: {
          items: [
            { individu: dept1, date: '2025-01-01', valeur: 12.5 },
            { individu: dept2, date: '2025-01-01', valeur: 30 },
            { individu: dept1, date: '2025-02-01', valeur: 13 },
          ],
        },
      })
      const second = await putBatch({
        indicateur,
        rawKey,
        body: {
          items: [
            { individu: dept1, date: '2025-01-01', valeur: 12.75 },
            { individu: dept2, date: '2025-01-01', valeur: 30 },
            { individu: dept2, date: '2025-02-01', valeur: 31 },
          ],
        },
      })

      expect(premier.status).toBe(200)
      expect(upsertValeursAvancementBatchResultApiModelSchema.parse(await premier.json())).toEqual({
        total: 3,
        created: 3,
        updated: 0,
      })
      expect(second.status).toBe(200)
      expect(upsertValeursAvancementBatchResultApiModelSchema.parse(await second.json())).toEqual({
        total: 3,
        created: 1,
        updated: 2,
      })
      expect(await compterValeurs({ indicateur })).toBe(4)
    }),
  )

  it(
    'rejette tout le lot en 400 BATCH_INVALID avec doublons et individus inconnus, sans rien écrire',
    integrationTest(async () => {
      const { indicateur, dept1, rawKey } = await indicateurAvecDeuxDepartements()

      const response = await putBatch({
        indicateur,
        rawKey,
        body: {
          items: [
            { individu: dept1, date: '2025-01-01', valeur: 1 },
            { individu: 'DEPT-INCONNU', date: '2025-01-01', valeur: 2 },
            { individu: dept1, date: '2025-01-01', valeur: 3 },
            { individu: 'DEPT-INCONNU', date: '2025-01-01', valeur: 4 },
          ],
        },
      })

      expect(response.status).toBe(400)
      const body = (await response.json()) as { details?: unknown }
      expect(body).toEqual({
        code: 'BATCH_INVALID',
        message: "Aucune valeur n'a été appliquée.",
        details: {
          errors: [
            { code: 'DUPLICATE_KEY', indices: [0, 2], individu: dept1, date: '2025-01-01' },
            {
              code: 'DUPLICATE_KEY',
              indices: [1, 3],
              individu: 'DEPT-INCONNU',
              date: '2025-01-01',
            },
            { code: 'INDIVIDU_INCONNU', indices: [1, 3], individu: 'DEPT-INCONNU' },
          ],
        },
      })
      expect(batchInvalidErrorDetailsApiModelSchema.safeParse(body.details).success).toBe(true)
      expect(await compterValeurs({ indicateur })).toBe(0)
    }),
  )

  // `INVALID_ITEM` est déclaré dans le schéma partagé mais jamais émis : un item mal
  // formé est rejeté par la validation Zod du corps, avant le handler.
  it(
    'rejette un item mal formé en 400 VALIDATION_ERROR, avec le chemin de l’item fautif',
    integrationTest(async () => {
      const { indicateur, dept1, rawKey } = await indicateurAvecDeuxDepartements()

      const response = await putBatch({
        indicateur,
        rawKey,
        body: {
          items: [
            { individu: dept1, date: '2025-01-01', valeur: 1 },
            { individu: dept1, date: 'pas-une-date', valeur: 2 },
          ],
        },
      })

      expect(response.status).toBe(400)
      const body = validationErrorApiModelSchema.parse(await response.json())
      expect(body.code).toBe('VALIDATION_ERROR')
      // `traduireIssuesValidation` lit l'index et le nom du champ dans `path` ; une
      // même date peut porter plusieurs issues (format, puis date calendaire).
      expect(body.details.issues.length).toBeGreaterThan(0)
      for (const issue of body.details.issues) expect(issue.path).toEqual(['items', 1, 'date'])
      expect(await compterValeurs({ indicateur })).toBe(0)
    }),
  )
})

describe.concurrent('PUT /indicateurs/{id}/valeurs — modalités', () => {
  it(
    'répond 400 avec le code et les modalités d’un axe non déclaré',
    integrationTest(async () => {
      const { indicateur, dept1, rawKey } = await indicateurAvecDeuxDepartements()
      const axe = testAxeId()
      await fixtures.modalite({ niveau: { axe: { publicId: axe } } })
      await fixtures.indicateurAxe({ indicateur: { publicId: indicateur }, axe: { publicId: axe } })
      const autre = await fixtures.modalite({ niveau: { axe: { publicId: testAxeId() } } })

      const response = await buildApp().request(`/indicateurs/${indicateur}/valeurs`, {
        method: 'PUT',
        headers: { Authorization: `Bearer ${rawKey}`, 'Content-Type': 'application/json' },
        body: JSON.stringify({
          individu: dept1,
          modalites: [autre.publicId],
          date: '2025-01-01',
          valeur: 1,
        }),
      })

      expect(response.status).toBe(400)
      expect(await response.json()).toEqual({
        code: 'AXE_NON_DECLARE',
        message: expect.stringContaining(autre.publicId),
        details: { modalites: [autre.publicId] },
      })
      expect(await compterValeurs({ indicateur })).toBe(0)
    }),
  )
})

describe.concurrent('GET /indicateurs/{id}/valeurs-par-combinaison', () => {
  // Un axe par entrée de `modalitesByAxe`, avec ce nombre de modalités.
  const seedIndicateurWithAxes = async (modalitesByAxe: ReadonlyArray<number>) => {
    const { indicateur, dept1, rawKey } = await indicateurAvecDeuxDepartements()
    const modaliteIds: string[] = []
    for (const [index, count] of modalitesByAxe.entries()) {
      const axe = { publicId: testAxeId() }
      for (const publicId of Array.from({ length: count }, testModaliteId)) {
        await fixtures.modalite({ publicId, niveau: { axe } })
        modaliteIds.push(publicId)
      }
      await fixtures.indicateurAxe({
        indicateur: { publicId: indicateur },
        axe,
        fonction: 'SUM',
        ordre: index + 1,
      })
    }
    return { indicateur, individu: dept1, rawKey, modaliteIds }
  }

  const getValeursByCombinaison = ({
    indicateur,
    individu,
    rawKey,
  }: {
    indicateur: string
    individu: string
    rawKey: string
  }) =>
    buildApp().request(`/indicateurs/${indicateur}/valeurs-par-combinaison?individu=${individu}`, {
      headers: { Authorization: `Bearer ${rawKey}` },
    })

  it(
    'répond 200 avec les séries par combinaison',
    integrationTest(async () => {
      await fixtures.feature({ key: 'TABLEAU_VALEURS', etat: 'ACTIVE' })
      const { indicateur, individu, rawKey, modaliteIds } = await seedIndicateurWithAxes([1])
      const [modalite = ''] = modaliteIds
      await fixtures.valeurAvancement({
        indicateur: { publicId: indicateur },
        individu: { publicId: individu },
        date: '2025-01-01',
        valeur: 4,
        combinaison: { modalites: [{ publicId: modalite }] },
      })

      const response = await getValeursByCombinaison({ indicateur, individu, rawKey })

      expect(response.status).toBe(200)
      expect(await response.json()).toEqual({
        items: [
          {
            modalites: [],
            valeurs: [
              {
                indicateur,
                individu,
                date: '2025-01-01',
                valeur: 4,
                type: 'derivee',
                fonctionAgregation: 'SUM',
                couverture: { nbEnfantsAvecValeur: 1, nbEnfantsTotal: 1 },
              },
            ],
          },
          {
            modalites: [modalite],
            valeurs: [{ indicateur, individu, date: '2025-01-01', valeur: 4, type: 'saisie' }],
          },
        ],
      })
    }),
  )

  it(
    'répond 400 avec le code et le nombre de combinaisons au-delà du plafond',
    integrationTest(async () => {
      await fixtures.feature({ key: 'TABLEAU_VALEURS', etat: 'ACTIVE' })
      // (45 + 1) × (45 + 1) = 2 116 combinaisons, « Tous » compris.
      const { indicateur, individu, rawKey } = await seedIndicateurWithAxes([45, 45])

      const response = await getValeursByCombinaison({ indicateur, individu, rawKey })

      expect(response.status).toBe(400)
      expect(await response.json()).toEqual({
        code: 'TROP_DE_COMBINAISONS',
        message: expect.stringContaining(String(MAX_COMBINAISONS_PAR_LECTURE)),
        details: { combinaisons: 2116, max: MAX_COMBINAISONS_PAR_LECTURE },
      })
    }),
  )

  it(
    'répond 404 tant que la feature est inactive',
    integrationTest(async () => {
      await fixtures.feature({ key: 'TABLEAU_VALEURS', etat: 'DESACTIVE' })
      const { indicateur, individu, rawKey } = await seedIndicateurWithAxes([1])

      const response = await getValeursByCombinaison({ indicateur, individu, rawKey })

      expect(response.status).toBe(404)
    }),
  )
})

describe.concurrent('GET /indicateurs/{id}/valeurs-par-individu', () => {
  const getValeursByIndividu = ({
    indicateur,
    individus,
    rawKey,
  }: {
    indicateur: string
    individus: ReadonlyArray<string>
    rawKey: string
  }) =>
    buildApp().request(
      `/indicateurs/${indicateur}/valeurs-par-individu?individus=${individus.join(',')}`,
      { headers: { Authorization: `Bearer ${rawKey}` } },
    )

  it(
    'répond 200 avec la série de chaque individu qui a une valeur',
    integrationTest(async () => {
      await fixtures.feature({ key: 'TABLEAU_VALEURS', etat: 'ACTIVE' })
      const { indicateur, dept1, dept2, rawKey } = await indicateurAvecDeuxDepartements()
      await fixtures.valeurAvancement({
        indicateur: { publicId: indicateur },
        individu: { publicId: dept1 },
        date: '2025-01-01',
        valeur: 4,
      })

      const response = await getValeursByIndividu({ indicateur, individus: [dept1, dept2], rawKey })

      expect(response.status).toBe(200)
      expect(await response.json()).toEqual({
        items: [
          {
            individu: dept1,
            valeurs: [
              { indicateur, individu: dept1, date: '2025-01-01', valeur: 4, type: 'saisie' },
            ],
          },
        ],
      })
    }),
  )

  it(
    'répond 404 tant que la feature est inactive',
    integrationTest(async () => {
      await fixtures.feature({ key: 'TABLEAU_VALEURS', etat: 'DESACTIVE' })
      const { indicateur, dept1, rawKey } = await indicateurAvecDeuxDepartements()

      const response = await getValeursByIndividu({ indicateur, individus: [dept1], rawKey })

      expect(response.status).toBe(404)
    }),
  )
})
