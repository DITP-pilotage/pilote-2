import { type DateTrunc } from '@pilote/kpilote-shared/dates'
import { type FonctionAgregation } from '@pilote/kpilote-shared/indicateur'
import { chunk, partition, uniq, zip } from 'es-toolkit'

import { getEmptyCombinaisonId } from '@/axe/combinaison'
import { type AxeCalcul, type ModaliteCalcul, type Selection } from '@/axe/modalites'
import { type Bucket, parseBucket } from '@/framework/bucket'
import { db } from '@/framework/persistence/dbStore'
import { type IndicateurAxeModel, type ModaliteModel } from '@/generated/prisma/models'
import {
  getPremieresValeursTronqueesForIndividus,
  getValeursTronqueesForIndividus,
} from '@/generated/prisma/sql'
import { loadFonctionsAgregation, loadSousArbre } from '@/indicateur/loadIndicateurIndividuContext'
import { getFonctionAgregationActive } from '@/indicateur/resolveAgregation'
import { buildGrapheSerie } from '@/valeurAvancement/buildGrapheSerie'
import { celluleKey, type SaisiesCellule } from '@/valeurAvancement/cellule'
import {
  type IndividuRef,
  type PointInterne,
  resolveSerieNoeud,
  type SaisieTronquee,
} from '@/valeurAvancement/resolveSerieNoeud'

export type SerieContext = {
  // Série d'un individu cible sur la sélection demandée ; vide s'il n'a aucune valeur.
  serieOf: (individu: IndividuRef) => ReadonlyArray<PointInterne>
  allNodes: Map<string, IndividuRef>
}

export type AxesIndicateur = {
  declarations: ReadonlyArray<IndicateurAxeModel>
  modalites: ReadonlyArray<ModaliteModel>
}

// Les axes déclarés par l'indicateur, dans leur ordre, et toutes leurs modalités.
export const loadAxesIndicateur = async (indicateurId: string): Promise<AxesIndicateur> => {
  const declarations = await db().indicateurAxe.findMany({
    where: { indicateurId },
    orderBy: { ordre: 'asc' },
  })
  if (declarations.length === 0) return { declarations, modalites: [] }
  const modalites = await db().modalite.findMany({
    where: { axeId: { in: declarations.map((declaration) => declaration.axeId) } },
  })
  return { declarations, modalites }
}

// Les points d'une série qu'une lecture demande : tous, les N derniers, ou le
// premier. Seuls ceux-là sont chargés et gardés.
type SerieWindow = { type: 'ALL' } | { type: 'LAST'; count: number } | { type: 'FIRST' }

// Des cibles saisies demandées sans leur parent se chargent par lots : la
// conversion des lignes d'un lot est le plus long calcul sans rendre la main.
const CIBLE_BATCH_SIZE = 50

// Ce qui se charge une fois (hiérarchie, axes), et ce qui s'accumule au fil des lots.
type Resolution = {
  indicateurId: string
  dateTrunc: DateTrunc
  // Les sélections lues, résolues ensemble : elles partagent les saisies chargées,
  // le graphe et le cache du moteur.
  selections: ReadonlyArray<Selection>
  window: SerieWindow
  cibleIds: ReadonlySet<string>
  hierarchy: {
    enfantsByParent: ReadonlyMap<string, ReadonlyArray<IndividuRef>>
    fonctionAgregationByReferentiel: ReadonlyMap<string, FonctionAgregation>
    referentielByIndividu: ReadonlyMap<string, string>
  }
  // Dans l'ordre de déclaration ; vide pour un indicateur sans axe.
  axes: ReadonlyArray<AxeCalcul>
  modalites: ReadonlyArray<ModaliteCalcul>
  // La combinaison vide seule pour un indicateur sans axe, null pour toutes.
  combinaisonIds: ReadonlyArray<string> | null
  // combinaisonId → (axeId → modaliteId), complété à chaque lot chargé.
  modalitesByCombinaison: Map<string, Map<string, string>>
  // Une seule instance par date distincte : un `PlainDate` pèse plus que la
  // valeur qu'il date, et un historique n'a que quelques dizaines de dates.
  dateByIso: Map<string, Bucket>
  // Séries résolues, une par sélection et dans leur ordre : celles des cibles, et
  // celles des individus agrégés tant que leur parent ne les a pas lues. Réduites
  // aux points demandés (`window`).
  seriesByIndividu: Map<string, ReadonlyArray<ReadonlyArray<PointInterne>>>
}

type ResolveSeriesParams = {
  indicateurId: string
  individusCibles: ReadonlyArray<IndividuRef>
  dateTrunc: DateTrunc
  // Déjà chargés par l'appelant qui en avait besoin avant le calcul, pour ne pas les relire.
  axes?: AxesIndicateur
}

// Sans sélection, « Tous » sur chaque axe.
type SelectionParams = { selection?: Selection }

// Résout les séries d'un ensemble d'individus cibles, sur une sélection, avec
// le moteur (`buildGrapheSerie` + `resolveSerieNoeud`).
//
// Le chargement suit le calcul : on ne descend sous un individu que si son
// référentiel agrège, on charge les saisies d'une fratrie (les enfants directs
// d'un même parent) en une requête, on calcule le parent, puis on oublie ce
// qui n'est pas une cible. La mémoire d'une requête est celle d'une fratrie et
// des séries gardées, pas celle de tout le sous-arbre.
//
// `window` : les points demandés. Une lecture limitée reste juste parce que les
// extrémités d'un nœud dérivé ne dépendent que des extrémités de ses enfants,
// cf. `loadResolveSerieContext` et `loadFirstPoints`.
const resolveSeries = async ({
  indicateurId,
  individusCibles,
  dateTrunc,
  axes,
  selections,
  window,
}: ResolveSeriesParams & { selections: ReadonlyArray<Selection>; window: SerieWindow }): Promise<{
  seriesByIndividu: ReadonlyMap<string, ReadonlyArray<ReadonlyArray<PointInterne>>>
  allNodes: Map<string, IndividuRef>
}> => {
  const [
    { allNodes, enfantsByParent },
    fonctionAgregationByReferentiel,
    { declarations, modalites },
  ] = await Promise.all([
    loadSousArbre(individusCibles),
    loadFonctionsAgregation(indicateurId),
    axes ?? loadAxesIndicateur(indicateurId),
  ])
  const hasAxes = declarations.length > 0

  const resolution: Resolution = {
    indicateurId,
    dateTrunc,
    selections,
    window,
    cibleIds: new Set(individusCibles.map((cible) => cible.id)),
    hierarchy: {
      enfantsByParent,
      fonctionAgregationByReferentiel,
      referentielByIndividu: new Map(
        [...allNodes.values()].map((individu) => [individu.id, individu.referentielId]),
      ),
    },
    axes: declarations.map((declaration) => ({
      id: declaration.axeId,
      fonction: declaration.fonction,
    })),
    modalites,
    combinaisonIds: hasAxes ? null : [await getEmptyCombinaisonId()],
    modalitesByCombinaison: new Map(),
    dateByIso: new Map(),
    seriesByIndividu: new Map(),
  }

  const [ciblesAgregees, ciblesSaisies] = partition([...individusCibles], (cible) =>
    isAgrege({ resolution, individu: cible }),
  )
  // Les cibles agrégées d'abord : leurs enfants cibles sont résolus au passage.
  for (const cible of ciblesAgregees) {
    await resolveAgrege({ resolution, individu: cible })
  }
  const remainingCibles = ciblesSaisies.filter(
    (cible) => !resolution.seriesByIndividu.has(cible.id),
  )
  for (const batch of chunk(remainingCibles, CIBLE_BATCH_SIZE)) {
    await resolveBatch({ resolution, individus: batch, saisis: batch, resolved: [], kept: batch })
  }

  return { seriesByIndividu: resolution.seriesByIndividu, allNodes }
}

// Séries des individus cibles.
//
// `lastPointCount` : nombre de derniers points à rendre par cible, null pour
// la série entière. Les N derniers points d'un nœud dérivé ne dépendent que des
// N derniers points de ses enfants (le report prend la dernière valeur connue
// de chaque enfant), donc on ne charge que les N dernières saisies par cellule.
export const loadResolveSerieContext = async ({
  lastPointCount = null,
  selection = new Map(),
  ...params
}: ResolveSeriesParams &
  SelectionParams & { lastPointCount?: number | null }): Promise<SerieContext> => {
  const { seriesByIndividu, allNodes } = await resolveSeries({
    ...params,
    selections: [selection],
    window: lastPointCount === null ? { type: 'ALL' } : { type: 'LAST', count: lastPointCount },
  })
  return { serieOf: (individu) => seriesByIndividu.get(individu.id)?.at(0) ?? [], allNodes }
}

// Séries entières d'un individu sur plusieurs sélections, dans l'ordre des
// sélections demandées ; une série vide pour une sélection sans valeur.
//
// Une seule résolution pour toutes : chaque fratrie n'est chargée qu'une fois, et
// un nœud que plusieurs sélections partagent ne se calcule qu'une fois.
export const loadSeriesBySelection = async ({
  individu,
  selections,
  ...params
}: Omit<ResolveSeriesParams, 'individusCibles'> & {
  individu: IndividuRef
  selections: ReadonlyArray<Selection>
}): Promise<ReadonlyArray<ReadonlyArray<PointInterne>>> => {
  const { seriesByIndividu } = await resolveSeries({
    ...params,
    individusCibles: [individu],
    selections,
    window: { type: 'ALL' },
  })
  return seriesByIndividu.get(individu.id) ?? selections.map(() => [])
}

// Premier point de la série entière de chaque individu cible, par id d'individu ;
// un individu sans valeur est absent.
//
// Une lecture à part de celle des derniers points : seul qui en a besoin la
// paie, et les deux se lancent en parallèle. Le premier point d'un nœud dérivé ne
// dépend que du premier point de ses enfants (le plus ancien bucket connu, et
// les enfants renseignés à ce bucket), donc on ne charge que la première saisie
// de chaque cellule.
export const loadFirstPoints = async ({
  selection = new Map(),
  ...params
}: ResolveSeriesParams & SelectionParams): Promise<ReadonlyMap<string, PointInterne>> => {
  const { seriesByIndividu } = await resolveSeries({
    ...params,
    selections: [selection],
    window: { type: 'FIRST' },
  })
  const firstPointByIndividu = new Map<string, PointInterne>()
  for (const cible of params.individusCibles) {
    const firstPoint = seriesByIndividu.get(cible.id)?.at(0)?.at(0)
    if (firstPoint) firstPointByIndividu.set(cible.id, firstPoint)
  }
  return firstPointByIndividu
}

// Même décision que la règle 1 du graphe : l'individu se calcule à partir de
// ses enfants.
const isAgrege = ({
  resolution,
  individu,
}: {
  resolution: Resolution
  individu: IndividuRef
}): boolean =>
  getFonctionAgregationActive({
    individuId: individu.id,
    hierarchy: resolution.hierarchy,
  }) !== null

// Résout un individu agrégé : ses enfants agrégés d'abord (en profondeur), puis
// lui-même à partir de leurs séries et des saisies de ses enfants saisis.
const resolveAgrege = async ({
  resolution,
  individu,
}: {
  resolution: Resolution
  individu: IndividuRef
}): Promise<void> => {
  if (resolution.seriesByIndividu.has(individu.id)) return

  const enfants = resolution.hierarchy.enfantsByParent.get(individu.id) ?? []
  const [agreges, saisis] = partition([...enfants], (enfant) =>
    isAgrege({ resolution, individu: enfant }),
  )
  for (const enfant of agreges) {
    await resolveAgrege({ resolution, individu: enfant })
  }

  const isCible = (enfant: IndividuRef): boolean => resolution.cibleIds.has(enfant.id)
  await resolveBatch({
    resolution,
    individus: [individu, ...enfants],
    saisis,
    resolved: agreges,
    kept: [individu, ...saisis.filter(isCible)],
  })
  // Un enfant agrégé a servi : sa série ne reste que s'il est demandé.
  for (const enfant of agreges) {
    if (!isCible(enfant)) resolution.seriesByIndividu.delete(enfant.id)
  }
}

// Résout un lot avec le moteur : charge les saisies des individus saisis,
// construit le graphe du lot, et garde les séries demandées. Les saisies, le
// graphe et le cache du moteur partent avec le lot.
const resolveBatch = async ({
  resolution,
  individus,
  saisis,
  resolved,
  kept,
}: {
  resolution: Resolution
  // Les individus du lot : le graphe y lit leur référentiel.
  individus: ReadonlyArray<IndividuRef>
  // Ceux dont on charge les saisies.
  saisis: ReadonlyArray<IndividuRef>
  // Ceux dont la série est déjà connue.
  resolved: ReadonlyArray<IndividuRef>
  // Ceux dont on garde la série.
  kept: ReadonlyArray<IndividuRef>
}): Promise<void> => {
  const { selections, hierarchy } = resolution
  const cellules = await loadCellules({ resolution, individus: saisis })
  const { graphe, noeud } = buildGrapheSerie({
    individus,
    enfantsByParent: hierarchy.enfantsByParent,
    fonctionAgregationByReferentiel: hierarchy.fonctionAgregationByReferentiel,
    axes: resolution.axes,
    modalites: resolution.modalites,
    cellules,
    modalitesByCombinaison: resolution.modalitesByCombinaison,
  })

  // Le moteur ne redescend pas sous un nœud présent dans son cache : les
  // séries déjà résolues y entrent, et rien n'est chargé sous leurs individus.
  const cache = new Map<string, ReadonlyArray<PointInterne>>()
  for (const individu of resolved) {
    const series = resolution.seriesByIndividu.get(individu.id) ?? []
    for (const [selection, serie] of zip(selections, series)) {
      cache.set(noeud({ individu, selection }).key, serie)
    }
  }

  for (const individu of kept) {
    const series: ReadonlyArray<PointInterne>[] = []
    for (const selection of selections) {
      const serie = await resolveSerieNoeud({
        noeud: noeud({ individu, selection }),
        graphe,
        cache,
      })
      series.push(keepWindowPoints({ serie, window: resolution.window }))
    }
    resolution.seriesByIndividu.set(individu.id, series)
  }
}

// Avec des saisies limitées, seuls les points demandés d'une série sont justes :
// on ne garde que ceux-là, et c'est cette série que le moteur relit pour calculer
// un parent.
const keepWindowPoints = ({
  serie,
  window,
}: {
  serie: ReadonlyArray<PointInterne>
  window: SerieWindow
}): ReadonlyArray<PointInterne> => {
  if (window.type === 'FIRST') return serie.slice(0, 1)
  if (window.type === 'LAST') return keepLastPoints({ serie, lastPointCount: window.count })
  return serie
}

// Avec des saisies limitées aux N dernières par cellule, seuls les N derniers
// points d'une série sont justes : on ne rend que ceux-là.
export const keepLastPoints = ({
  serie,
  lastPointCount,
}: {
  serie: ReadonlyArray<PointInterne>
  lastPointCount: number | null
}): ReadonlyArray<PointInterne> =>
  lastPointCount === null ? serie : serie.slice(Math.max(serie.length - lastPointCount, 0))

// Saisies des individus, par cellule, et modalités des combinaisons qu'on
// découvre (indicateur à axes).
const loadCellules = async ({
  resolution,
  individus,
}: {
  resolution: Resolution
  individus: ReadonlyArray<IndividuRef>
}): Promise<SaisiesCellule[]> => {
  const cellules = await loadSaisiesTronquees({
    indicateurId: resolution.indicateurId,
    individuIds: individus.map((individu) => individu.id),
    dateTrunc: resolution.dateTrunc,
    combinaisonIds: resolution.combinaisonIds,
    window: resolution.window,
    dateByIso: resolution.dateByIso,
  })
  if (resolution.axes.length === 0) return cellules

  const { modalitesByCombinaison } = resolution
  const newCombinaisonIds = uniq(cellules.map((cellule) => cellule.combinaisonId)).filter(
    (combinaisonId) => !modalitesByCombinaison.has(combinaisonId),
  )
  if (newCombinaisonIds.length === 0) return cellules

  const rows = await db().combinaisonModalite.findMany({
    where: { combinaisonId: { in: newCombinaisonIds } },
  })
  for (const row of rows) {
    const modaliteByAxe = modalitesByCombinaison.get(row.combinaisonId) ?? new Map<string, string>()
    modaliteByAxe.set(row.axeId, row.modaliteId)
    modalitesByCombinaison.set(row.combinaisonId, modaliteByAxe)
  }
  return cellules
}

type SaisiesTronqueesParams = {
  indicateurId: string
  individuIds: ReadonlyArray<string>
  dateTrunc: DateTrunc
  combinaisonIds: ReadonlyArray<string> | null
  window: SerieWindow
}

// La première saisie de chaque cellule, ou ses N dernières (toutes sans limite).
const querySaisiesTronquees = ({
  indicateurId,
  individuIds,
  dateTrunc,
  combinaisonIds,
  window,
}: SaisiesTronqueesParams) => {
  const combinaisons = combinaisonIds === null ? null : [...combinaisonIds]
  if (window.type === 'FIRST') {
    return db().$queryRawTyped(
      getPremieresValeursTronqueesForIndividus(
        indicateurId,
        [...individuIds],
        dateTrunc,
        combinaisons,
      ),
    )
  }
  return db().$queryRawTyped(
    getValeursTronqueesForIndividus(
      indicateurId,
      [...individuIds],
      dateTrunc,
      combinaisons,
      window.type === 'LAST' ? window.count : null,
    ),
  )
}

// Saisies tronquées, par cellule. `combinaisonIds` à null : toutes les
// combinaisons de l'indicateur.
const loadSaisiesTronquees = async ({
  dateByIso,
  ...params
}: SaisiesTronqueesParams & { dateByIso: Map<string, Bucket> }): Promise<SaisiesCellule[]> => {
  if (params.individuIds.length === 0) return []
  const rows = await querySaisiesTronquees(params)
  const cellules = new Map<string, SaisiesCellule & { saisies: SaisieTronquee[] }>()
  for (const row of rows) {
    if (!row.bucket) continue
    const cellule = { individuId: row.individuId, combinaisonId: row.combinaisonId }
    const key = celluleKey(cellule)
    const current = cellules.get(key) ?? { ...cellule, saisies: [] }
    current.saisies.push({
      bucket: sharedBucket({ dateByIso, iso: row.bucket }),
      dateOrigine: sharedBucket({ dateByIso, iso: row.dateOrigine }),
      valeur: row.valeur,
    })
    cellules.set(key, current)
  }
  return [...cellules.values()]
}

const sharedBucket = ({
  dateByIso,
  iso,
}: {
  dateByIso: Map<string, Bucket>
  iso: string
}): Bucket => {
  const known = dateByIso.get(iso)
  if (known) return known
  const bucket = parseBucket(iso)
  dateByIso.set(iso, bucket)
  return bucket
}
