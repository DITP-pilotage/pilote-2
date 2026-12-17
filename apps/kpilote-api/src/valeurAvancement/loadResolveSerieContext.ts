import { isFonctionCalculAxe } from '@pilote/kpilote-shared/axe'
import { type DateTrunc } from '@pilote/kpilote-shared/dates'
import { type FonctionAgregation } from '@pilote/kpilote-shared/indicateur'
import { chunk, groupBy, partition, uniq } from 'es-toolkit'

import { getEmptyCombinaisonId } from '@/axe/combinaison'
import {
  type ArbreModalites,
  type AxeCalcul,
  buildArbreModalites,
  isMarginale,
  type ModaliteCalcul,
  type Selection,
} from '@/axe/modalites'
import { isCombinaisonLue } from '@/axe/observationsIndividu'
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

// Les axes de plusieurs indicateurs, en deux requêtes : une lecture groupée les lit
// pour tous ses indicateurs.
export const loadAxesByIndicateur = async (
  indicateurIds: ReadonlyArray<string>,
): Promise<ReadonlyMap<string, AxesIndicateur>> => {
  const declarations = await db().indicateurAxe.findMany({
    where: { indicateurId: { in: [...indicateurIds] } },
    orderBy: { ordre: 'asc' },
  })
  const axeIds = uniq(declarations.map((declaration) => declaration.axeId))
  const modalites =
    axeIds.length === 0 ? [] : await db().modalite.findMany({ where: { axeId: { in: axeIds } } })
  const declarationsByIndicateur = groupBy(declarations, (declaration) => declaration.indicateurId)
  const modalitesByAxe = groupBy(modalites, (modalite) => modalite.axeId)
  return new Map(
    indicateurIds.map((indicateurId) => {
      const indicateurDeclarations = declarationsByIndicateur[indicateurId] ?? []
      return [
        indicateurId,
        {
          declarations: indicateurDeclarations,
          modalites: indicateurDeclarations.flatMap(
            (declaration) => modalitesByAxe[declaration.axeId] ?? [],
          ),
        },
      ]
    }),
  )
}

// Les points d'une série qu'une lecture demande : tous, les N derniers, ou le
// premier. Seuls ceux-là sont chargés et gardés.
export type SerieWindow = { type: 'ALL' } | { type: 'LAST'; count: number } | { type: 'FIRST' }

// Des cibles saisies demandées sans leur parent se chargent par lots : la
// conversion des lignes d'un lot est le plus long calcul sans rendre la main.
const CIBLE_BATCH_SIZE = 50

// Ce qui se charge une fois (hiérarchie, axes), et ce qui s'accumule au fil des lots.
export type Resolution = {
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
  arbre: ArbreModalites
  // La combinaison vide seule pour un indicateur sans axe, null pour toutes.
  combinaisonIds: ReadonlyArray<string> | null
  // combinaisonId → (axeId → modaliteId), complété à chaque lot chargé.
  modalitesByCombinaison: Map<string, Map<string, string>>
  // Rangs des sélections lues, par leur clé sur les axes de l'indicateur.
  selectionIndexesByKey: ReadonlyMap<string, ReadonlyArray<number>>
  // combinaisonId → rangs des sélections lues sous lesquelles elle tombe.
  selectionIndexesByCombinaison: Map<string, ReadonlyArray<number>>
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

// Sans sélection, la marginale de chaque axe.
type SelectionParams = { selection?: Selection }

// Ce qu'une résolution lit avant tout calcul : le sous-arbre des cibles, les fonctions
// d'agrégation et les axes de l'indicateur. Une lecture groupée les charge pour tous
// ses indicateurs à la fois (`loadLastPointsByIndicateur`).
export type ResolutionMetadata = {
  enfantsByParent: ReadonlyMap<string, ReadonlyArray<IndividuRef>>
  allNodes: ReadonlyMap<string, IndividuRef>
  fonctionAgregationByReferentiel: ReadonlyMap<string, FonctionAgregation>
  axes: AxesIndicateur
  // Lue seulement pour un indicateur sans axe : ses saisies portent toutes sur elle.
  emptyCombinaisonId: string | null
}

const loadResolutionMetadata = async ({
  indicateurId,
  individusCibles,
  axes,
}: {
  indicateurId: string
  individusCibles: ReadonlyArray<IndividuRef>
  axes: AxesIndicateur | undefined
}): Promise<ResolutionMetadata & { allNodes: Map<string, IndividuRef> }> => {
  const [{ allNodes, enfantsByParent }, fonctionAgregationByReferentiel, axesIndicateur] =
    await Promise.all([
      loadSousArbre(individusCibles),
      loadFonctionsAgregation(indicateurId),
      axes ?? loadAxesIndicateur(indicateurId),
    ])
  const emptyCombinaisonId =
    axesIndicateur.declarations.length > 0 ? null : await getEmptyCombinaisonId()
  return {
    allNodes,
    enfantsByParent,
    fonctionAgregationByReferentiel,
    axes: axesIndicateur,
    emptyCombinaisonId,
  }
}

export const buildResolution = ({
  indicateurId,
  individusCibles,
  dateTrunc,
  selections,
  window,
  metadata,
}: {
  indicateurId: string
  individusCibles: ReadonlyArray<IndividuRef>
  dateTrunc: DateTrunc
  selections: ReadonlyArray<Selection>
  window: SerieWindow
  metadata: ResolutionMetadata
}): Resolution => {
  const { declarations, modalites } = metadata.axes
  const axesCalcul = declarations.map((declaration) => ({
    id: declaration.axeId,
    fonction: declaration.fonction,
  }))
  return {
    indicateurId,
    dateTrunc,
    selections,
    window,
    cibleIds: new Set(individusCibles.map((cible) => cible.id)),
    hierarchy: {
      enfantsByParent: metadata.enfantsByParent,
      fonctionAgregationByReferentiel: metadata.fonctionAgregationByReferentiel,
      referentielByIndividu: new Map(
        [...metadata.allNodes.values()].map((individu) => [individu.id, individu.referentielId]),
      ),
    },
    axes: axesCalcul,
    modalites,
    arbre: buildArbreModalites(modalites),
    combinaisonIds: metadata.emptyCombinaisonId === null ? null : [metadata.emptyCombinaisonId],
    modalitesByCombinaison: new Map(),
    selectionIndexesByKey: groupSelectionIndexesByKey({ axes: axesCalcul, selections }),
    selectionIndexesByCombinaison: new Map(),
    dateByIso: new Map(),
    seriesByIndividu: new Map(),
  }
}

// Un lot du calcul : les saisies d'une fratrie (ou d'un paquet de cibles saisies) à
// charger, et ce que le moteur en tire.
export type ResolutionStep = {
  // Les individus du lot : le graphe y lit leur référentiel.
  individus: ReadonlyArray<IndividuRef>
  // Ceux dont on charge les saisies.
  saisis: ReadonlyArray<IndividuRef>
  // Ceux dont la série est déjà connue.
  resolved: ReadonlyArray<IndividuRef>
  // Ceux dont on garde la série.
  kept: ReadonlyArray<IndividuRef>
  // Ceux dont la série s'oublie après le lot : les enfants agrégés qui ont servi au
  // parent sans être demandés.
  forgotten: ReadonlyArray<IndividuRef>
}

// Les lots d'une résolution, dans l'ordre du calcul. Ils ne dépendent que de la
// hiérarchie et des fonctions d'agrégation, pas des saisies : on les connaît avant
// toute lecture, et une lecture groupée aligne ceux de plusieurs indicateurs.
//
// Le chargement suit le calcul : on ne descend sous un individu que si son
// référentiel agrège, on charge les saisies d'une fratrie (les enfants directs
// d'un même parent) en une requête, on calcule le parent, puis on oublie ce
// qui n'est pas une cible. La mémoire d'une requête est celle d'une fratrie et
// des séries gardées, pas celle de tout le sous-arbre.
export const planResolution = ({
  resolution,
  individusCibles,
}: {
  resolution: Resolution
  individusCibles: ReadonlyArray<IndividuRef>
}): ReadonlyArray<ResolutionStep> => {
  const steps: ResolutionStep[] = []
  // Les individus dont la série sera connue à ce point du calcul.
  const knownIds = new Set<string>()
  const isCible = (individu: IndividuRef): boolean => resolution.cibleIds.has(individu.id)

  // Un individu agrégé : ses enfants agrégés d'abord (en profondeur), puis lui-même à
  // partir de leurs séries et des saisies de ses enfants saisis.
  const planAgrege = (individu: IndividuRef): void => {
    if (knownIds.has(individu.id)) return
    const enfants = resolution.hierarchy.enfantsByParent.get(individu.id) ?? []
    const [agreges, saisis] = partition([...enfants], (enfant) =>
      isAgrege({ resolution, individu: enfant }),
    )
    for (const enfant of agreges) planAgrege(enfant)
    const step: ResolutionStep = {
      individus: [individu, ...enfants],
      saisis,
      resolved: agreges,
      kept: [individu, ...saisis.filter(isCible)],
      forgotten: agreges.filter((enfant) => !isCible(enfant)),
    }
    steps.push(step)
    for (const kept of step.kept) knownIds.add(kept.id)
    for (const forgotten of step.forgotten) knownIds.delete(forgotten.id)
  }

  const [ciblesAgregees, ciblesSaisies] = partition([...individusCibles], (cible) =>
    isAgrege({ resolution, individu: cible }),
  )
  // Les cibles agrégées d'abord : leurs enfants cibles sont résolus au passage.
  for (const cible of ciblesAgregees) planAgrege(cible)
  const remainingCibles = ciblesSaisies.filter((cible) => !knownIds.has(cible.id))
  for (const batch of chunk(remainingCibles, CIBLE_BATCH_SIZE)) {
    steps.push({ individus: batch, saisis: batch, resolved: [], kept: batch, forgotten: [] })
  }
  return steps
}

// Calcule un lot à partir de ses saisies, déjà chargées.
export const runResolutionStep = async ({
  resolution,
  step,
  saisies,
}: {
  resolution: Resolution
  step: ResolutionStep
  saisies: ReadonlyArray<SaisiesCellule>
}): Promise<void> => {
  const cellules = await withCombinaisonModalites({ resolution, cellules: saisies })
  await resolveBatch({ resolution, step, cellules })
  for (const enfant of step.forgotten) resolution.seriesByIndividu.delete(enfant.id)
}

// Résout les séries d'un ensemble d'individus cibles, sur une sélection, avec
// le moteur (`buildGrapheSerie` + `resolveSerieNoeud`), lot après lot
// (`planResolution`).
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
  const metadata = await loadResolutionMetadata({ indicateurId, individusCibles, axes })
  const resolution = buildResolution({
    indicateurId,
    individusCibles,
    dateTrunc,
    selections,
    window,
    metadata,
  })
  for (const step of planResolution({ resolution, individusCibles })) {
    const saisies = await loadSaisiesTronquees({
      indicateurId,
      individuIds: step.saisis.map((individu) => individu.id),
      dateTrunc,
      combinaisonIds: resolution.combinaisonIds,
      window,
      dateByIso: resolution.dateByIso,
    })
    await runResolutionStep({ resolution, step, saisies })
  }
  return { seriesByIndividu: resolution.seriesByIndividu, allNodes: metadata.allNodes }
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

// Résout un lot avec le moteur : construit le graphe du lot à partir de ses saisies,
// et garde les séries demandées. Les saisies, le graphe et le cache du moteur partent
// avec le lot.
const resolveBatch = async ({
  resolution,
  step: { individus, saisis, resolved, kept },
  cellules,
}: {
  resolution: Resolution
  step: ResolutionStep
  cellules: ReadonlyArray<SaisiesCellule>
}): Promise<void> => {
  const { selections, hierarchy } = resolution
  const { graphe, noeud } = buildGrapheSerie({
    individus,
    enfantsByParent: hierarchy.enfantsByParent,
    fonctionAgregationByReferentiel: hierarchy.fonctionAgregationByReferentiel,
    axes: resolution.axes,
    modalites: resolution.modalites,
    cellules,
    modalitesByCombinaison: resolution.modalitesByCombinaison,
    resolvedIndividuIds: new Set(resolved.map((individu) => individu.id)),
  })
  const saisiIds = new Set(saisis.map((individu) => individu.id))
  const indexesBySaisi = groupSelectionIndexesBySaisi({ resolution, cellules })

  const cache = new Map<string, ReadonlyArray<PointInterne>>()
  for (const individu of kept) {
    const indexes = saisiIds.has(individu.id)
      ? (indexesBySaisi.get(individu.id) ?? new Set<number>())
      : listSelectionIndexesOfEnfants({ resolution, individu, indexesBySaisi })
    const series = selections.map(() => EMPTY_SERIE)
    for (const index of indexes) {
      const selection = selections[index]
      if (!selection) continue
      // Le moteur ne redescend pas sous un nœud présent dans son cache : les séries déjà
      // résolues y entrent, et rien n'est chargé sous leurs individus.
      for (const enfant of resolved) {
        const serie = resolution.seriesByIndividu.get(enfant.id)?.[index] ?? EMPTY_SERIE
        cache.set(noeud({ individu: enfant, selection }).key, serie)
      }
      const serie = await resolveSerieNoeud({
        noeud: noeud({ individu, selection }),
        graphe,
        cache,
      })
      series[index] = keepWindowPoints({ serie, window: resolution.window })
    }
    resolution.seriesByIndividu.set(individu.id, series)
  }
}

const EMPTY_SERIE: ReadonlyArray<PointInterne> = []

// Une série n'a de points que sur une sélection observée : sous laquelle tombe au moins une
// combinaison saisie de l'individu ou d'un de ses descendants. Les autres sélections restent
// vides sans passer par le moteur. Une lecture de tout le cube (`loadSeriesBySelection`) en
// demande des centaines pour chaque individu du sous-arbre, la plupart jamais saisies.

// Clé d'une sélection sur les axes de l'indicateur, marginale comprise.
const MARGINALE_KEY = '*'
const selectionKeyOf = (modaliteIds: ReadonlyArray<string>): string => modaliteIds.join('~')

const groupSelectionIndexesByKey = ({
  axes,
  selections,
}: {
  axes: ReadonlyArray<AxeCalcul>
  selections: ReadonlyArray<Selection>
}): Map<string, number[]> => {
  const indexesByKey = new Map<string, number[]>()
  for (const [index, selection] of selections.entries()) {
    const key = selectionKeyOf(axes.map((axe) => selection.get(axe.id) ?? MARGINALE_KEY))
    indexesByKey.set(key, [...(indexesByKey.get(key) ?? []), index])
  }
  return indexesByKey
}

// Une modalité et ses ancêtres, de la plus fine à la racine.
const listAncestors = ({
  arbre,
  modaliteId,
}: {
  arbre: ArbreModalites
  modaliteId: string
}): string[] => {
  const ancestors: string[] = []
  for (
    let id: string | null = modaliteId;
    id !== null;
    id = arbre.modaliteById.get(id)?.parentId ?? null
  ) {
    ancestors.push(id)
  }
  return ancestors
}

// Rangs des sélections lues qui contiennent une combinaison : sur chaque axe calculé, la
// marginale, sa modalité ou l'un de ses ancêtres ; sur un axe sans calcul, sa modalité seule, ou
// la marginale si elle n'en a pas (même règle que `isCombinaisonInSelection`). On énumère ces
// sélections au lieu de tester chacune de celles qu'on lit.
const listSelectionIndexes = ({
  resolution,
  combinaisonId,
}: {
  resolution: Resolution
  combinaisonId: string
}): ReadonlyArray<number> => {
  const known = resolution.selectionIndexesByCombinaison.get(combinaisonId)
  if (known) return known
  // Une combinaison absente de `modalitesByCombinaison` n'a pas de modalité (la combinaison vide).
  const modaliteByAxe = resolution.modalitesByCombinaison.get(combinaisonId)
  const keys = resolution.axes.reduce<string[][]>(
    (prefixes, axe) => {
      const choices = listSelectionChoices({
        arbre: resolution.arbre,
        axe,
        modaliteId: modaliteByAxe?.get(axe.id),
      })
      return prefixes.flatMap((prefix) => choices.map((choice) => [...prefix, choice]))
    },
    [[]],
  )
  const indexes = keys.flatMap(
    (key) => resolution.selectionIndexesByKey.get(selectionKeyOf(key)) ?? [],
  )
  resolution.selectionIndexesByCombinaison.set(combinaisonId, indexes)
  return indexes
}

// Les choix d'un axe qui contiennent une modalité de combinaison (absente : la marginale).
const listSelectionChoices = ({
  arbre,
  axe,
  modaliteId,
}: {
  arbre: ArbreModalites
  axe: AxeCalcul
  modaliteId: string | undefined
}): string[] => {
  if (isMarginale(modaliteId)) return [MARGINALE_KEY]
  if (!isFonctionCalculAxe(axe.fonction)) return [modaliteId]
  return [MARGINALE_KEY, ...listAncestors({ arbre, modaliteId })]
}

// Rangs des sélections observées de chaque individu saisi du lot.
const groupSelectionIndexesBySaisi = ({
  resolution,
  cellules,
}: {
  resolution: Resolution
  cellules: ReadonlyArray<SaisiesCellule>
}): Map<string, Set<number>> => {
  const indexesBySaisi = new Map<string, Set<number>>()
  for (const cellule of cellules) {
    if (cellule.saisies.length === 0) continue
    const indexes = indexesBySaisi.get(cellule.individuId) ?? new Set<number>()
    for (const index of listSelectionIndexes({
      resolution,
      combinaisonId: cellule.combinaisonId,
    })) {
      indexes.add(index)
    }
    indexesBySaisi.set(cellule.individuId, indexes)
  }
  return indexesBySaisi
}

// Rangs des sélections observées d'un individu agrégé : celles d'au moins un de ses enfants,
// saisi dans le lot ou déjà résolu.
const listSelectionIndexesOfEnfants = ({
  resolution,
  individu,
  indexesBySaisi,
}: {
  resolution: Resolution
  individu: IndividuRef
  indexesBySaisi: ReadonlyMap<string, ReadonlySet<number>>
}): Set<number> => {
  const indexes = new Set<number>()
  for (const enfant of resolution.hierarchy.enfantsByParent.get(individu.id) ?? []) {
    for (const index of indexesBySaisi.get(enfant.id) ?? []) indexes.add(index)
    const series = resolution.seriesByIndividu.get(enfant.id) ?? []
    for (const [index, serie] of series.entries()) {
      if (serie.length > 0) indexes.add(index)
    }
  }
  return indexes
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

// Les modalités des combinaisons qu'on découvre dans les saisies d'un lot (indicateur
// à axes).
const withCombinaisonModalites = async ({
  resolution,
  cellules,
}: {
  resolution: Resolution
  cellules: ReadonlyArray<SaisiesCellule>
}): Promise<ReadonlyArray<SaisiesCellule>> => {
  if (resolution.axes.length === 0) return cellules

  const { modalitesByCombinaison } = resolution
  const newCombinaisonIds = uniq(cellules.map((cellule) => cellule.combinaisonId)).filter(
    (combinaisonId) => !modalitesByCombinaison.has(combinaisonId),
  )
  if (newCombinaisonIds.length > 0) {
    const rows = await db().combinaisonModalite.findMany({
      where: { combinaisonId: { in: newCombinaisonIds } },
    })
    // La combinaison vide n'a pas de ligne : elle reste sans modalité.
    for (const combinaisonId of newCombinaisonIds) {
      modalitesByCombinaison.set(combinaisonId, new Map())
    }
    for (const row of rows) {
      modalitesByCombinaison.get(row.combinaisonId)?.set(row.axeId, row.modaliteId)
    }
  }
  // Une saisie sur un niveau qu'un axe calcule est gardée, mais pas lue.
  return cellules.filter((cellule) =>
    isCombinaisonLue({
      axes: resolution.axes,
      arbre: resolution.arbre,
      modaliteByAxe: modalitesByCombinaison.get(cellule.combinaisonId) ?? new Map(),
    }),
  )
}

export type SaisieTronqueeRow = Omit<getValeursTronqueesForIndividus.Result, 'indicateurId'>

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
      [indicateurId],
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
  return toSaisiesCellules({ rows, dateByIso })
}

// Les lignes d'une requête de saisies, regroupées par cellule. Les dates passent par
// `dateByIso` : une seule instance par date distincte.
export const toSaisiesCellules = ({
  rows,
  dateByIso,
}: {
  rows: ReadonlyArray<SaisieTronqueeRow>
  dateByIso: Map<string, Bucket>
}): SaisiesCellule[] => {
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
