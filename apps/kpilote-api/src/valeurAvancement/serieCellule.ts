import { type FonctionAgregation } from '@pilote/kpilote-shared/indicateur'

import { type Bucket, type BucketKey, compareBuckets, formatBucket } from '@/framework/bucket'
import { yieldToEventLoop } from '@/framework/concurrency'
import { Decimal } from '@/framework/decimal'
import { aggregate } from '@/indicateur/resolveAgregation'

export type SaisieTronquee = {
  bucket: Bucket
  dateOrigine: Bucket
  valeur: Decimal
}

export type ContributionInterne = {
  individuPublicId: string
  // Modalités fixées de la cellule enfant ; vide sans axe.
  modalites: ReadonlyArray<string>
  valeur: Decimal | null
  dateOrigine: Bucket | null
  source: 'saisie' | 'derivee' | 'manquante'
}

export type PointInterne =
  | { type: 'saisie'; bucket: Bucket; dateOrigine: Bucket; valeur: Decimal }
  | {
      type: 'derivee'
      bucket: Bucket
      valeur: Decimal
      fonctionAgregation: FonctionAgregation
      contributions: ContributionInterne[]
      couverture: { nbEnfantsAvecValeur: number; nbEnfantsTotal: number }
    }

// Une cellule du graphe de calcul, réduite à ce que le calcul des séries en lit : un individu et, pour un indicateur à axes,
// les modalités fixées (la marginale sur les autres axes). `key` l'identifie dans
// le graphe et dans le cache.
export type CelluleRef = {
  key: string
  individuPublicId: string
  // publicIds des modalités fixées, dans l'ordre de déclaration des axes.
  modalites: ReadonlyArray<string>
}

export type AgregationCellule = {
  fonction: FonctionAgregation
  enfants: ReadonlyArray<CelluleRef>
}

// Graphe consommé par le moteur : une cellule agrégée a ses enfants et la fonction
// qui les combine ; une cellule absente de `agregationByCellule` est saisie. Construit
// par `buildGrapheCalcul`, avec ou sans axe.
export type GrapheCalcul = {
  agregationByCellule: ReadonlyMap<string, AgregationCellule>
  saisiesByCellule: ReadonlyMap<string, ReadonlyArray<SaisieTronquee>>
}

// Calcule la série d'une cellule du graphe.
//
// Async pour pouvoir yielder l'event loop entre les buckets d'une dérivée
// (cf. `computeSerieDerivee` + `yieldToEventLoop`). Sans ce yield, une
// résolution profonde sur un gros arbre (ex. France → ~35k communes) ×
// historique long (5 ans en `dateTrunc='day'`) cumule des centaines de
// milliers d'ops Decimal en synchrone — ~50× plus lentes que des `number`
// natifs — et bloque la node pendant plusieurs secondes, gelant les
// requêtes concurrentes. Le coût micro-task ajouté reste négligeable face
// au temps de calcul lui-même.
//
// Le cache est indexé par `cellule.key`.
export const computeSerieCellule = async ({
  cellule,
  graphe,
  cache,
}: {
  cellule: CelluleRef
  graphe: GrapheCalcul
  cache: Map<string, ReadonlyArray<PointInterne>>
}): Promise<ReadonlyArray<PointInterne>> => {
  const cached = cache.get(cellule.key)
  if (cached) return cached

  const agregation = graphe.agregationByCellule.get(cellule.key)
  const serie = agregation
    ? await computeSerieDerivee({ agregation, graphe, cache })
    : computeSerieSaisie({ cellule, graphe })

  cache.set(cellule.key, serie)
  return serie
}

const computeSerieSaisie = ({
  cellule,
  graphe,
}: {
  cellule: CelluleRef
  graphe: GrapheCalcul
}): ReadonlyArray<PointInterne> => {
  const saisies = graphe.saisiesByCellule.get(cellule.key) ?? []
  return saisies.map(({ bucket, dateOrigine, valeur }) => ({
    type: 'saisie',
    bucket,
    dateOrigine,
    valeur,
  }))
}

// Même ordre que `localeCompare`, sans recréer le collator à chaque comparaison.
const collator = new Intl.Collator()

const sortKeyOf = (cellule: CelluleRef): string =>
  [cellule.individuPublicId, ...cellule.modalites].join('|')

// Tri stable par publicId (puis modalités) pour des contributions déterministes, avec la
// clé de chaque enfant calculée une seule fois.
const sortCellules = (cellules: ReadonlyArray<CelluleRef>): CelluleRef[] =>
  cellules
    .map((cellule) => ({ cellule, sortKey: sortKeyOf(cellule) }))
    .sort((a, b) => collator.compare(a.sortKey, b.sortKey))
    .map(({ cellule }) => cellule)

// Un enfant d'une série dérivée, et la lecture de sa dernière valeur connue.
type Enfant = { cellule: CelluleRef; lastPointAt: LastPointReader }

// Calcule la série dérivée d'un parent à partir de ses enfants directs (cf. design doc D3) :
// - un point par bucket rencontré dans la série d'au moins un enfant ;
// - ce point agrège la dernière valeur connue de chaque enfant à cette date (report) ;
// - un enfant sans valeur connue ne bloque pas le point : il y figure en `manquante`.
const computeSerieDerivee = async ({
  agregation,
  graphe,
  cache,
}: {
  agregation: AgregationCellule
  graphe: GrapheCalcul
  cache: Map<string, ReadonlyArray<PointInterne>>
}): Promise<ReadonlyArray<PointInterne>> => {
  // Enfants résolus l'un après l'autre : chaque sous-arbre n'est calculé qu'une fois (cache),
  // donc le parallélisme n'apporterait rien et empêcherait le yield bucket par bucket d'avoir
  // l'effet voulu.
  const enfants: Enfant[] = []
  const series: ReadonlyArray<PointInterne>[] = []
  for (const cellule of sortCellules(agregation.enfants)) {
    const serie = await computeSerieCellule({ cellule, graphe, cache })
    series.push(serie)
    enfants.push({ cellule, lastPointAt: createLastPointReader(serie) })
  }

  const points: PointInterne[] = []
  for (const bucket of listBuckets(series)) {
    // Yield à chaque bucket : voir doc en tête de `computeSerieCellule`.
    await yieldToEventLoop()
    points.push(computePointDerive({ bucket, fonction: agregation.fonction, enfants }))
  }
  return points
}

// Les buckets distincts de plusieurs séries, du plus ancien au plus récent. Dédoublonnés par
// leur clé ISO : `PlainDate` n'a pas d'égalité de valeur pour `Set` ou `Map`.
const listBuckets = (series: ReadonlyArray<ReadonlyArray<PointInterne>>): Bucket[] => {
  const bucketByKey = new Map<BucketKey, Bucket>()
  for (const serie of series) {
    for (const { bucket } of serie) {
      const key = formatBucket(bucket)
      if (!bucketByKey.has(key)) bucketByKey.set(key, bucket)
    }
  }
  return [...bucketByKey.values()].sort(compareBuckets)
}

// Le dernier point connu d'une série à un bucket ; `undefined` avant le premier.
type LastPointReader = (bucket: Bucket) => PointInterne | undefined

// Report des valeurs d'une série. Les buckets se demandent du plus ancien au plus récent : le
// lecteur ne fait qu'avancer dans la série, qui n'est parcourue qu'une fois en tout.
//
//   série : janvier 10, juin 20
//   janvier → 10, mars → 10 (report), juin → 20, août → 20 (report)
const createLastPointReader = (serie: ReadonlyArray<PointInterne>): LastPointReader => {
  let knownCount = 0
  return (bucket) => {
    while (isKnownAt({ point: serie[knownCount], bucket })) knownCount += 1
    return serie[knownCount - 1]
  }
}

const isKnownAt = ({
  point,
  bucket,
}: {
  point: PointInterne | undefined
  bucket: Bucket
}): boolean => point !== undefined && compareBuckets(point.bucket, bucket) <= 0

// Le point d'un parent à un bucket. Au moins un enfant y a une valeur : le bucket vient de
// l'une de leurs séries.
const computePointDerive = ({
  bucket,
  fonction,
  enfants,
}: {
  bucket: Bucket
  fonction: FonctionAgregation
  enfants: ReadonlyArray<Enfant>
}): PointInterne => {
  const contributions: ContributionInterne[] = []
  const valeurs: Decimal[] = []
  for (const { cellule, lastPointAt } of enfants) {
    const point = lastPointAt(bucket)
    contributions.push(toContribution({ cellule, point }))
    if (point) valeurs.push(point.valeur)
  }
  return {
    type: 'derivee',
    bucket,
    valeur: aggregate({ valeurs, fonction }),
    fonctionAgregation: fonction,
    contributions,
    couverture: { nbEnfantsAvecValeur: valeurs.length, nbEnfantsTotal: enfants.length },
  }
}

const toContribution = ({
  cellule: { individuPublicId, modalites },
  point,
}: {
  cellule: CelluleRef
  point: PointInterne | undefined
}): ContributionInterne => {
  if (!point) {
    return { individuPublicId, modalites, valeur: null, dateOrigine: null, source: 'manquante' }
  }
  return {
    individuPublicId,
    modalites,
    valeur: point.valeur,
    // Une saisie porte sa date d'origine, avant troncature ; un point dérivé n'a que son bucket.
    dateOrigine: point.type === 'saisie' ? point.dateOrigine : point.bucket,
    source: point.type,
  }
}
