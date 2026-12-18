import { bucketOfDate, type DateTrunc } from '@pilote/kpilote-shared/dates'
import { type Temporal } from '@js-temporal/polyfill'
import { type SensSouhaite } from '@pilote/kpilote-shared/indicateur'

import { type BucketKey, compareBuckets } from '@/framework/bucket'
import { type IndividuRef } from '@/individu/individuRef'
import { loadResolveObjectifContext } from '@/objectifIndicateurIndividu/loadResolveObjectifContext'
import {
  type PointObjectifInterne,
  type ResolveObjectifContext,
  resolveObjectifIndividu,
} from '@/objectifIndicateurIndividu/resolveObjectifIndividu'
import {
  loadFirstPoints,
  loadResolveSerieContext,
} from '@/valeurAvancement/loadResolveSerieContext'
import {
  findObjectifApplicable,
  needsValeurInitiale,
  type ObjectifBrut,
  resolveTauxProgression,
  type TauxProgressionPoint,
  type ValeurBrute,
  type ValeurInitiale,
} from '@/valeurAvancement/resolveTauxProgression'
import { type PointInterne } from '@/valeurAvancement/serieCellule'

// Pipeline complet de calcul du taux de progression pour un indicateur et un
// lot de cibles : charge les contextes (série dérivée + objectifs), résout
// série et objectifs par individu, et applique le resolver pur. Buckets de
// valeurs et d'objectifs sont indépendamment paramétrables (la contrainte
// `dateTruncObjectif >= dateTruncValeur` est validée en amont côté schema).
// Mutualisé entre la query "liste pour un indicateur" et la query "agrégat
// collection" (cf. `docs/taux-progression.md`).
export const computeTauxProgressionPoints = async ({
  indicateurId,
  sensSouhaite,
  individusCibles,
  dateTruncValeur,
  dateTruncObjectif,
  lastPointCount = null,
}: {
  indicateurId: string
  sensSouhaite: SensSouhaite
  individusCibles: ReadonlyArray<IndividuRef>
  dateTruncValeur: DateTrunc
  dateTruncObjectif: DateTrunc
  // Nombre de derniers points de valeur à rendre par cible ; null pour toute la série.
  lastPointCount?: number | null
}): Promise<TauxProgressionPoint[]> => {
  if (individusCibles.length === 0) return []

  const context = await loadTauxProgressionContext({
    indicateurId,
    sensSouhaite,
    individusCibles,
    dateTruncValeur,
    dateTruncObjectif,
    lastPointCount,
  })
  return buildTauxProgressionPoints({ individusCibles, sensSouhaite, ...context })
}

type TauxProgressionContext = {
  serieOf: (individu: IndividuRef) => ReadonlyArray<PointInterne>
  firstPointByIndividu: ReadonlyMap<string, PointInterne> | null
  objectifCtx: ResolveObjectifContext
}

const loadTauxProgressionContext = async ({
  indicateurId,
  sensSouhaite,
  individusCibles,
  dateTruncValeur,
  dateTruncObjectif,
  lastPointCount,
}: {
  indicateurId: string
  sensSouhaite: SensSouhaite
  individusCibles: ReadonlyArray<IndividuRef>
  dateTruncValeur: DateTrunc
  dateTruncObjectif: DateTrunc
  lastPointCount: number | null
}): Promise<TauxProgressionContext> => {
  // La série entière porte déjà son premier point : la valeur initiale ne se charge
  // à part que pour une lecture limitée aux derniers points.
  const isSerieEntiere = lastPointCount === null

  // Indicateur à axes : la série d'un individu est la marginale de chaque axe,
  // le taux est donc marginale / objectif de l'individu (D6).
  const [{ serieOf }, { ctx: objectifCtx }, loadedFirstPoints] = await Promise.all([
    loadResolveSerieContext({
      indicateurId,
      individusCibles,
      dateTrunc: dateTruncValeur,
      lastPointCount,
    }),
    loadResolveObjectifContext({
      indicateurId,
      individusCibles,
      dateTrunc: dateTruncObjectif,
    }),
    isSerieEntiere
      ? null
      : loadValeursInitiales({
          indicateurId,
          sensSouhaite,
          individusCibles,
          dateTrunc: dateTruncValeur,
        }),
  ])
  return {
    serieOf,
    firstPointByIndividu: isSerieEntiere
      ? firstPointsOfSeries({ individusCibles, serieOf })
      : loadedFirstPoints,
    objectifCtx,
  }
}

export type DernierTauxProgression = Pick<
  TauxProgressionPoint,
  'tauxProgression' | 'valeurCible' | 'dateCible' | 'valeurInitiale' | 'dateValeurInitiale'
>

// Taux d'un individu sur sa dernière valeur. Sans valeur, il reste sa cible : celle
// qui s'applique à la date du jour, selon la même règle que pour une valeur
// (`findObjectifApplicable`), et sans taux. null si l'individu n'a pas d'objectif.
export const computeLatestTauxProgression = async ({
  indicateurId,
  sensSouhaite,
  individu,
  dateTrunc,
  today,
}: {
  indicateurId: string
  sensSouhaite: SensSouhaite
  individu: IndividuRef
  dateTrunc: DateTrunc
  today: Temporal.PlainDate
}): Promise<DernierTauxProgression | null> => {
  const context = await loadTauxProgressionContext({
    indicateurId,
    sensSouhaite,
    individusCibles: [individu],
    dateTruncValeur: dateTrunc,
    dateTruncObjectif: dateTrunc,
    lastPointCount: 1,
  })
  const objectifCache: ObjectifCache = new Map()
  const point = buildTauxProgressionPoints({
    individusCibles: [individu],
    sensSouhaite,
    objectifCache,
    ...context,
  }).at(-1)
  if (point) return point

  const objectif = findObjectifApplicable({
    date: bucketOfDate({ date: today, dateTrunc }),
    objectifs: sortedObjectifsOf({
      individuId: individu.id,
      objectifCtx: context.objectifCtx,
      objectifCache,
    }),
  })
  if (!objectif) return null
  return { ...objectif, tauxProgression: null, valeurInitiale: null, dateValeurInitiale: null }
}

// Premier point de la série entière de chaque cible, par id d'individu, pour un
// indicateur à la baisse. null à la hausse : son taux ne part pas d'une valeur
// initiale, on ne la charge pas.
export const loadValeursInitiales = async ({
  indicateurId,
  sensSouhaite,
  individusCibles,
  dateTrunc,
}: {
  indicateurId: string
  sensSouhaite: SensSouhaite
  individusCibles: ReadonlyArray<IndividuRef>
  dateTrunc: DateTrunc
}): Promise<ReadonlyMap<string, PointInterne> | null> => {
  if (!needsValeurInitiale(sensSouhaite)) return null
  if (individusCibles.length === 0) return new Map()
  return loadFirstPoints({ indicateurId, individusCibles, dateTrunc })
}

const firstPointsOfSeries = ({
  individusCibles,
  serieOf,
}: {
  individusCibles: ReadonlyArray<IndividuRef>
  serieOf: (individu: IndividuRef) => ReadonlyArray<PointInterne>
}): ReadonlyMap<string, PointInterne> => {
  const firstPointByIndividu = new Map<string, PointInterne>()
  for (const cible of individusCibles) {
    const firstPoint = serieOf(cible).at(0)
    if (firstPoint) firstPointByIndividu.set(cible.id, firstPoint)
  }
  return firstPointByIndividu
}

// Le calcul pur, sur des séries et des objectifs déjà chargés : un appelant qui a
// déjà résolu les séries n'a pas à les recharger.
export const buildTauxProgressionPoints = ({
  individusCibles,
  serieOf,
  firstPointByIndividu,
  objectifCtx,
  sensSouhaite,
  objectifCache = new Map(),
}: {
  individusCibles: ReadonlyArray<IndividuRef>
  serieOf: (individu: IndividuRef) => ReadonlyArray<PointInterne>
  // Premier point de la série entière de chaque individu, par id ; null s'il n'a
  // pas été chargé. Un indicateur à la baisse doit l'avoir chargé
  // (`loadValeursInitiales`).
  firstPointByIndividu: ReadonlyMap<string, PointInterne> | null
  objectifCtx: ResolveObjectifContext
  sensSouhaite: SensSouhaite
  // Objectifs déjà résolus, par individu : un appelant qui en relit après le calcul
  // les retrouve sans refaire la résolution.
  objectifCache?: ObjectifCache
}): TauxProgressionPoint[] => {
  const valeurs: ValeurBrute[] = []
  const objectifsByIndividu = new Map<string, ObjectifBrut[]>()
  const valeurInitialeByIndividu = new Map<string, ValeurInitiale>()

  const withValeurInitiale = needsValeurInitiale(sensSouhaite)
  // Sans elle, tous les taux à la baisse sortiraient vides sans raison.
  if (withValeurInitiale && firstPointByIndividu === null) {
    throw new Error(
      'Valeur initiale non chargée : un indicateur à la baisse en a besoin (`loadValeursInitiales`).',
    )
  }

  for (const cible of individusCibles) {
    const firstPoint = withValeurInitiale ? firstPointByIndividu?.get(cible.id) : undefined
    if (firstPoint) {
      valeurInitialeByIndividu.set(cible.id, { valeur: firstPoint.valeur, date: firstPoint.bucket })
    }

    for (const point of serieOf(cible)) {
      valeurs.push({
        individuId: cible.id,
        individuPublicId: cible.publicId,
        date: point.bucket,
        valeur: point.valeur,
      })
    }

    const objectifs = sortedObjectifsOf({ individuId: cible.id, objectifCtx, objectifCache })
    if (objectifs.length === 0) continue
    objectifsByIndividu.set(cible.id, objectifs)
  }

  return resolveTauxProgression({
    valeurs,
    objectifsByIndividu,
    sensSouhaite,
    valeurInitialeByIndividu,
  })
}

type ObjectifCache = Map<string, ReadonlyMap<BucketKey, PointObjectifInterne>>

// Objectifs d'un individu, saisis ou agrégés, du plus ancien au plus récent.
const sortedObjectifsOf = ({
  individuId,
  objectifCtx,
  objectifCache,
}: {
  individuId: string
  objectifCtx: ResolveObjectifContext
  objectifCache: ObjectifCache
}): ObjectifBrut[] =>
  [...resolveObjectifIndividu({ individuId, ctx: objectifCtx, cache: objectifCache }).values()]
    .map((point) => ({ dateCible: point.bucket, valeurCible: point.valeur }))
    .sort((a, b) => compareBuckets(a.dateCible, b.dateCible))
