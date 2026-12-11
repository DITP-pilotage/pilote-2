import {
  type IndicateurListApiModel,
  type ListIndicateursQuery,
} from '@pilote/kpilote-shared/indicateur'
import { hasSituationFilter, matchesSituationFilters } from '@pilote/kpilote-shared/situation'
import { ResultAsync } from 'neverthrow'

import { db } from '@/framework/persistence/dbStore'
import { paginateBySegments } from '@/framework/persistence/paginateBySegments'
import { type Prisma } from '@/generated/prisma/client'
import { buildIndicateursWhere } from '@/indicateur/buildIndicateursWhere'
import { loadIndicateurSituations } from '@/indicateur/loadIndicateurSituations'
import { indicateurApiModelInclude, toIndicateurApiModel } from '@/indicateur/utils'
import { loadSelectedIndividus } from '@/individu/loadSelectedIndividus'

type ListIndicateursParams = {
  query: ListIndicateursQuery
}

export const listIndicateurs = (
  params: ListIndicateursParams,
): ResultAsync<IndicateurListApiModel, never> => ResultAsync.fromSafePromise(build(params))

const build = async ({ query }: ListIndicateursParams): Promise<IndicateurListApiModel> => {
  const where = await withSituationFilters({
    where: buildIndicateursWhere(query),
    query,
  })

  const segments = await buildSegments({ where, selectedPublicIds: query.individus })
  const [page, total] = await Promise.all([
    paginateBySegments({
      segments,
      cursor: query.cursor,
      pageSize: query.pageSize,
      findMany: (args) =>
        db().indicateur.findMany({
          ...args,
          orderBy: { id: 'asc' },
          include: indicateurApiModelInclude,
        }),
    }),
    db().indicateur.count({ where }),
  ])

  // Une seule requête pour toutes les dernières valeurs de la page (évite le N+1).
  // La date est en `YYYY-MM-DD` : MAX lexicographique = MAX chronologique.
  // Toutes combinaisons confondues (cf. getIndicateurByPublicId).
  const maxDates = await db().valeurAvancement.groupBy({
    by: ['indicateurId'],
    where: { indicateurId: { in: page.rows.map((row) => row.id) } },
    _max: { date: true },
  })
  const dateParIndicateur = new Map(maxDates.map((m) => [m.indicateurId, m._max.date]))
  return {
    items: page.rows.map((row) =>
      toIndicateurApiModel({
        indicateur: row,
        dateDerniereValeur: dateParIndicateur.get(row.id) ?? null,
      }),
    ),
    pagination: page.pagination,
    total,
  }
}

// Avec un filtre de situation, la liste ne garde que les indicateurs lisibles
// qu'il retient : les indicateurs sans individu lu n'ont pas de situation.
const withSituationFilters = async ({
  where,
  query,
}: {
  where: Prisma.IndicateurWhereInput
  query: ListIndicateursQuery
}): Promise<Prisma.IndicateurWhereInput> => {
  const filters = { confiances: query.confiances ?? [], alertes: query.alertes ?? [] }
  if (!hasSituationFilter(filters)) return where
  const situations = await loadIndicateurSituations({ where, individus: query.individus })
  const retainedIds = [...situations]
    .filter(([, situation]) => matchesSituationFilters({ situation, filters }))
    .map(([indicateurId]) => indicateurId)
  return { AND: [where, { id: { in: retainedIds } }] }
}

// Avec une sélection, les indicateurs qu'elle concerne passent en tête : ceux
// dont un référentiel lié est celui d'un individu sélectionné. La sélection ne
// filtre rien, elle ordonne.
const buildSegments = async ({
  where,
  selectedPublicIds,
}: {
  where: Prisma.IndicateurWhereInput
  selectedPublicIds: ReadonlyArray<string> | undefined
}): Promise<Prisma.IndicateurWhereInput[]> => {
  if (selectedPublicIds === undefined) return [where]
  const selectedIndividus = await loadSelectedIndividus(selectedPublicIds)
  const concernedBySelection: Prisma.IndicateurWhereInput = {
    referentiels: {
      some: {
        referentielId: { in: selectedIndividus.map((individu) => individu.referentielId) },
      },
    },
  }
  return [{ AND: [where, concernedBySelection] }, { AND: [where, { NOT: concernedBySelection }] }]
}
