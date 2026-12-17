import { type DateTrunc } from '@pilote/kpilote-shared/dates'
import { type FonctionAgregation } from '@pilote/kpilote-shared/indicateur'
import { chunk, groupBy } from 'es-toolkit'

import { type BucketKey, parseBucket } from '@/framework/bucket'
import { withConcurrency } from '@/framework/concurrency'
import { db } from '@/framework/persistence/dbStore'
import { getObjectifsTronquesForIndividus } from '@/generated/prisma/sql'
import {
  assertOneReadingPerIndicateur,
  type IndicateurReading,
  loadFonctionsAgregation,
  loadSousArbre,
  type ReadingsHierarchy,
  sousArbreOf,
} from '@/indicateur/loadIndicateurIndividuContext'
import {
  type ObjectifSaisieBucketise,
  type PointObjectifInterne,
  resolveObjectifIndividu,
  type ResolveObjectifContext,
} from '@/objectifIndicateurIndividu/resolveObjectifIndividu'
import { type IndividuRef } from '@/valeurAvancement/resolveSerieNoeud'

export type ObjectifHierarchy = {
  indicateurId: string
  allNodes: Map<string, IndividuRef>
  enfantsByParent: Map<string, IndividuRef[]>
  fonctionAgregationByReferentiel: Map<string, FonctionAgregation>
  referentielByIndividu: Map<string, string>
}

// Le sous-arbre des cibles et les fonctions d'agrégation, qui ne dépendent pas
// du découpage : un appelant qui lit les objectifs à plusieurs découpages ne
// les charge qu'une fois.
export const loadObjectifHierarchy = async ({
  indicateurId,
  individusCibles,
}: {
  indicateurId: string
  individusCibles: ReadonlyArray<IndividuRef>
}): Promise<ObjectifHierarchy> => {
  const [{ allNodes, enfantsByParent }, fonctionAgregationByReferentiel] = await Promise.all([
    loadSousArbre(individusCibles),
    loadFonctionsAgregation(indicateurId),
  ])
  return {
    indicateurId,
    allNodes,
    enfantsByParent,
    fonctionAgregationByReferentiel,
    referentielByIndividu: new Map(
      [...allNodes.values()].map((individu) => [individu.id, individu.referentielId]),
    ),
  }
}

export const buildResolveObjectifContext = async ({
  hierarchy,
  dateTrunc,
}: {
  hierarchy: ObjectifHierarchy
  dateTrunc: DateTrunc
}): Promise<ResolveObjectifContext> => ({
  enfantsByParent: hierarchy.enfantsByParent,
  fonctionAgregationByReferentiel: hierarchy.fonctionAgregationByReferentiel,
  referentielByIndividu: hierarchy.referentielByIndividu,
  objectifBucketByIndividu: await loadObjectifsBucketises({
    indicateurId: hierarchy.indicateurId,
    individuIds: [...hierarchy.allNodes.keys()],
    dateTrunc,
  }),
})

export const loadResolveObjectifContext = async ({
  indicateurId,
  individusCibles,
  dateTrunc,
}: {
  indicateurId: string
  individusCibles: ReadonlyArray<IndividuRef>
  dateTrunc: DateTrunc
}): Promise<{ ctx: ResolveObjectifContext; allNodes: Map<string, IndividuRef> }> => {
  const hierarchy = await loadObjectifHierarchy({ indicateurId, individusCibles })
  const ctx = await buildResolveObjectifContext({ hierarchy, dateTrunc })
  return { ctx, allNodes: hierarchy.allNodes }
}

const loadObjectifsBucketises = async ({
  indicateurId,
  individuIds,
  dateTrunc,
}: {
  indicateurId: string
  individuIds: ReadonlyArray<string>
  dateTrunc: DateTrunc
}): Promise<Map<string, Map<BucketKey, ObjectifSaisieBucketise>>> => {
  if (individuIds.length === 0) return new Map()
  const rows = await db().$queryRawTyped(
    getObjectifsTronquesForIndividus([indicateurId], [...individuIds], dateTrunc),
  )
  return bucketiseObjectifs(rows)
}

const bucketiseObjectifs = (
  rows: ReadonlyArray<getObjectifsTronquesForIndividus.Result>,
): Map<string, Map<BucketKey, ObjectifSaisieBucketise>> => {
  const result = new Map<string, Map<BucketKey, ObjectifSaisieBucketise>>()
  for (const row of rows) {
    if (!row.bucket) continue
    const bucket = parseBucket(row.bucket)
    const buckets = result.get(row.individuId) ?? new Map<BucketKey, ObjectifSaisieBucketise>()
    buckets.set(row.bucket, { bucket, valeur: row.valeurCible })
    result.set(row.individuId, buckets)
  }
  return result
}

// Une requête rend les objectifs de tout le sous-arbre de l'individu lu, pour chacun de
// ses indicateurs : on en borne le nombre pour borner ce qu'elle tient en mémoire.
export const MAX_INDICATEURS_PER_OBJECTIFS_QUERY = 20

// Les objectifs d'un paquet d'indicateurs lus sur le même individu, en une requête,
// résolus aussitôt : leurs contextes ne survivent pas au paquet.
const resolveBatch = async ({
  batch,
  hierarchy,
  dateTrunc,
}: {
  batch: ReadonlyArray<IndicateurReading>
  hierarchy: ReadingsHierarchy
  dateTrunc: DateTrunc
}): Promise<ReadonlyArray<readonly [string, ReadonlyMap<BucketKey, PointObjectifInterne>]>> => {
  const [first] = batch
  if (!first) return []
  const { allNodes, enfantsByParent } = sousArbreOf({ hierarchy, individu: first.individu })
  const rows = await db().$queryRawTyped(
    getObjectifsTronquesForIndividus(
      batch.map((reading) => reading.indicateurId),
      [...allNodes.keys()],
      dateTrunc,
    ),
  )
  const rowsByIndicateur = groupBy(rows, (row) => row.indicateurId)
  const referentielByIndividu = new Map(
    [...allNodes.values()].map((individu) => [individu.id, individu.referentielId]),
  )
  return batch.map(({ indicateurId, individu }) => {
    const ctx: ResolveObjectifContext = {
      enfantsByParent,
      fonctionAgregationByReferentiel:
        hierarchy.fonctionsByIndicateur.get(indicateurId) ?? new Map(),
      referentielByIndividu,
      objectifBucketByIndividu: bucketiseObjectifs(rowsByIndicateur[indicateurId] ?? []),
    }
    return [
      indicateurId,
      resolveObjectifIndividu({ individuId: individu.id, ctx, cache: new Map() }),
    ] as const
  })
}

// Les objectifs de chaque indicateur sur son individu lu, par id d'indicateur : pour
// chacun, ceux de `resolveObjectifIndividu` sur `loadResolveObjectifContext`. Les
// indicateurs lus sur un même individu se lisent par paquets, une requête par paquet.
export const resolveObjectifsByIndicateur = async ({
  readings,
  hierarchy,
  dateTrunc,
}: {
  readings: ReadonlyArray<IndicateurReading>
  hierarchy: ReadingsHierarchy
  dateTrunc: DateTrunc
}): Promise<ReadonlyMap<string, ReadonlyMap<BucketKey, PointObjectifInterne>>> => {
  assertOneReadingPerIndicateur(readings)
  const batches = Object.values(groupBy(readings, (reading) => reading.individu.id)).flatMap(
    (group) => chunk(group, MAX_INDICATEURS_PER_OBJECTIFS_QUERY),
  )
  const resolved = await withConcurrency(
    batches.map((batch) => () => resolveBatch({ batch, hierarchy, dateTrunc })),
  )
  return new Map(resolved.flat())
}
