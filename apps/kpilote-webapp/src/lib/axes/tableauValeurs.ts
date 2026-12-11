import { type FonctionAgregationAxe } from '@pilote/kpilote-shared/axe'
import { errorApiModelSchema } from '@pilote/kpilote-shared/error'
import { MAX_INDIVIDUS_PAR_REQUETE } from '@pilote/kpilote-shared/individusCsv'
import {
  buildModaliteTree,
  depthFirst,
  type ModaliteTree,
  TOUS_ID,
} from '@pilote/kpilote-shared/modaliteTree'
import { toMap } from '@pilote/kpilote-shared/record'
import { pluralize } from '@pilote/kpilote-shared/texte'
import {
  type ValeurAvancementSummaryApiModel,
  type ValeursCombinaisonApiModel,
} from '@pilote/kpilote-shared/valeurAvancement'
import {
  buildAxeIndexByModalite,
  buildSeriesByCombinaison,
  type CelluleValeur,
  type CombinaisonIds,
  combinaisonKey,
  listPeriodes,
  type SeriesByCombinaison,
} from '@pilote/kpilote-shared/valeursCombinaison'
import { chunk, groupBy, keyBy, mapValues, sortBy, uniq } from 'es-toolkit'

import { type AxeWithModalites } from '@/lib/axes/selection'
import { formatNumberFr } from '@/lib/format'

export type AxeTableau = {
  id: string
  nom: string
  fonction: FonctionAgregationAxe
  tree: ModaliteTree
}

export type TableauValeursContext = {
  axes: ReadonlyArray<AxeTableau>
  axeIndexByModalite: ReadonlyMap<string, number>
  series: SeriesByCombinaison
  periodes: ReadonlyArray<string>
}

// « Tous » est la marginale d'un axe : avec plusieurs axes, son nom dit lequel.
export const buildTableauValeursContext = ({
  axes,
  items,
}: {
  // Dans l'ordre de déclaration sur l'indicateur.
  axes: ReadonlyArray<AxeWithModalites & { fonction: FonctionAgregationAxe }>
  items: ReadonlyArray<ValeursCombinaisonApiModel>
}): TableauValeursContext => {
  const axeIndexByModalite = buildAxeIndexByModalite(axes)
  const series = buildSeriesByCombinaison({ items, axeIndexByModalite, axesCount: axes.length })
  return {
    axes: axes.map((axe) => ({
      id: axe.id,
      nom: axe.nom,
      fonction: axe.fonction,
      tree: buildModaliteTree({ modalites: axe.modalites, tousNom: `Tous (${axe.nom})` }),
    })),
    axeIndexByModalite,
    series,
    periodes: listPeriodes(series),
  }
}

// Ce qu'on met en lignes ou en colonnes : les individus, les périodes, ou un axe désigné par
// son index de déclaration. Une dimension qui n'est sur aucun bord est fixée par son sélecteur.
export const DIMENSION_INDIVIDUS = 'individus'
export const DIMENSION_PERIODES = 'periodes'
export type Dimension = typeof DIMENSION_INDIVIDUS | typeof DIMENSION_PERIODES | number

export type Layout = { rows: Dimension; columns: Dimension }

// Avec des axes : le premier axe en lignes, pour l'individu choisi. Sans axe : les individus.
// Dans les deux cas, les périodes en colonnes.
export const initialLayout = (axesCount: number): Layout => ({
  rows: axesCount > 0 ? 0 : DIMENSION_INDIVIDUS,
  columns: DIMENSION_PERIODES,
})

export const hasDimension = ({
  layout,
  dimension,
}: {
  layout: Layout
  dimension: Dimension
}): boolean => layout.rows === dimension || layout.columns === dimension

// Choisir une dimension déjà sur l'autre bord échange les deux.
export const withRows = ({
  layout,
  dimension,
}: {
  layout: Layout
  dimension: Dimension
}): Layout =>
  dimension === layout.columns
    ? { rows: dimension, columns: layout.rows }
    : { ...layout, rows: dimension }

export const withColumns = ({
  layout,
  dimension,
}: {
  layout: Layout
  dimension: Dimension
}): Layout =>
  dimension === layout.rows
    ? { rows: layout.columns, columns: dimension }
    : { ...layout, columns: dimension }

// La valeur d'un sélecteur de dimension : un axe y est écrit par son index.
export const parseDimension = (value: string): Dimension => {
  if (value === DIMENSION_INDIVIDUS) return DIMENSION_INDIVIDUS
  if (value === DIMENSION_PERIODES) return DIMENSION_PERIODES
  return Number(value)
}

// Une disposition qui compare les individus ne tient plus quand on ne peut plus les comparer :
// on revient à la disposition de départ. Sans axe, les individus restent en lignes (le seul
// individu choisi).
export const resolveLayout = ({
  layout,
  canCompareIndividus,
  axesCount,
}: {
  layout: Layout
  canCompareIndividus: boolean
  axesCount: number
}): Layout => {
  if (canCompareIndividus) return layout
  if (!hasDimension({ layout, dimension: DIMENSION_INDIVIDUS })) return layout
  return initialLayout(axesCount)
}

// Une cellule du tableau : un individu, une combinaison, une période.
export type CelluleTarget = { individu: string; ids: CombinaisonIds; periode: string }

const withHeader = (
  cellule: CelluleTarget,
  { dimension, id }: { dimension: Dimension; id: string },
): CelluleTarget => {
  if (dimension === DIMENSION_INDIVIDUS) return { ...cellule, individu: id }
  if (dimension === DIMENSION_PERIODES) return { ...cellule, periode: id }
  return {
    ...cellule,
    ids: cellule.ids.map((current, index) => (index === dimension ? id : current)),
  }
}

// La cellule au croisement d'une ligne et d'une colonne : chaque en-tête donne la valeur de sa
// dimension, les autres dimensions gardent celle de leur sélecteur (`fixed`).
export const buildCellule = ({
  layout,
  fixed,
  row,
  column,
}: {
  layout: Layout
  fixed: CelluleTarget
  row: string
  column: string
}): CelluleTarget =>
  [
    { dimension: layout.rows, id: row },
    { dimension: layout.columns, id: column },
  ].reduce(withHeader, fixed)

// La cellule est-elle encore dans le tableau : son individu et sa modalité sur chaque bord
// peuvent avoir disparu quand on a replié leur parent.
export const isCelluleDisplayed = ({
  layout,
  target,
  visibleIndividuIds,
  headerIdsOf,
}: {
  layout: Layout
  target: CelluleTarget
  visibleIndividuIds: ReadonlySet<string>
  // Les modalités affichées d'un axe, dans l'état de son arbre (déplié ou non).
  headerIdsOf: (axeIndex: number) => ReadonlyArray<string>
}): boolean =>
  [layout.rows, layout.columns].every((dimension) => {
    if (dimension === DIMENSION_INDIVIDUS) return visibleIndividuIds.has(target.individu)
    if (dimension === DIMENSION_PERIODES) return true
    const id = target.ids[dimension]
    return id !== undefined && headerIdsOf(dimension).includes(id)
  })

export const serieKey = ({ individu, ids }: { individu: string; ids: CombinaisonIds }): string =>
  `${individu}|${combinaisonKey(ids)}`

// Les séries que montre le tableau, par individu puis par combinaison.
export type SeriesByIndividu = ReadonlyMap<string, SeriesByCombinaison>

// Une lecture de `GET /indicateurs/{id}/valeurs` : une combinaison, quelques individus.
export type IndividusRead = { ids: CombinaisonIds; individuIds: ReadonlyArray<string> }

// Les combinaisons à lire quand on compare les individus : celle des sélecteurs, ou une par
// en-tête quand un axe est sur l'autre bord.
export const listCombinaisonsToRead = ({
  layout,
  fixedIds,
  headerIdsOf,
}: {
  layout: Layout
  fixedIds: CombinaisonIds
  // Les modalités affichées d'un axe, dans l'état de son arbre (déplié ou non).
  headerIdsOf: (axeIndex: number) => ReadonlyArray<string>
}): CombinaisonIds[] => {
  const other = layout.rows === DIMENSION_INDIVIDUS ? layout.columns : layout.rows
  if (typeof other !== 'number') return [fixedIds]
  return headerIdsOf(other).map((id) =>
    fixedIds.map((current, index) => (index === other ? id : current)),
  )
}

// Une lecture par combinaison et par fratrie affichée, découpée quand la fratrie dépasse ce que
// l'API lit en une fois (`MAX_INDIVIDUS_PAR_REQUETE`).
export const listReads = ({
  combinaisons,
  siblingGroups,
}: {
  combinaisons: ReadonlyArray<CombinaisonIds>
  siblingGroups: ReadonlyArray<ReadonlyArray<string>>
}): IndividusRead[] =>
  combinaisons.flatMap((ids) =>
    siblingGroups.flatMap((siblings) =>
      chunk([...siblings], MAX_INDIVIDUS_PAR_REQUETE).map((part) => ({ ids, individuIds: part })),
    ),
  )

// Les cellules des lectures marquées, par `serieKey` : celles qui ne sont pas encore revenues
// (le tableau reste affiché pendant qu'on déplie un individu ou une modalité, seules ces
// cellules attendent), ou celles qui ont échoué.
export const listSerieKeysWhere = ({
  reads,
  flags,
}: {
  reads: ReadonlyArray<IndividusRead>
  // Dans l'ordre des lectures.
  flags: ReadonlyArray<boolean>
}): Set<string> =>
  new Set(
    reads.flatMap((read, index) =>
      flags[index] ? read.individuIds.map((individu) => serieKey({ individu, ids: read.ids })) : [],
    ),
  )

export const buildSeriesByIndividu = (
  reads: ReadonlyArray<{
    ids: CombinaisonIds
    items: ReadonlyArray<ValeurAvancementSummaryApiModel>
  }>,
): SeriesByIndividu => {
  const series = reads.flatMap(({ ids, items }) =>
    Object.entries(groupBy(items, (item) => item.individu)).map(([individu, valeurs]) => ({
      individu,
      ids,
      valeurs: sortBy(valeurs, [(point) => point.date]),
    })),
  )
  return toMap(
    mapValues(
      groupBy(series, (serie) => serie.individu),
      (seriesOfIndividu) => toMap(keyBy(seriesOfIndividu, (serie) => combinaisonKey(serie.ids))),
    ),
  )
}

// Chaque date où au moins un individu a un point, sur au moins une combinaison.
export const listPeriodesOfIndividus = (series: SeriesByIndividu): string[] =>
  uniq([...series.values()].flatMap((byCombinaison) => listPeriodes(byCombinaison))).sort()

// Les modalités affichées d'un axe : celles de son arbre, sans les enfants d'une modalité
// repliée.
export const listVisibleModaliteIds = ({
  tree,
  collapsed,
}: {
  tree: ModaliteTree
  collapsed: ReadonlySet<string>
}): string[] => depthFirst({ tree, isOpen: (id) => !collapsed.has(id) }).map((node) => node.id)

// Au-delà, un arbre déplié d'emblée noie le tableau : on replie les parentes du premier niveau.
const AUTO_COLLAPSE_AT = 40

export const initialCollapsed = (tree: ModaliteTree): ReadonlySet<string> => {
  if (tree.size - 1 <= AUTO_COLLAPSE_AT) return new Set()
  const roots = tree.get(TOUS_ID)?.children ?? []
  return new Set(roots.filter((id) => tree.get(id)?.kind === 'parente'))
}

// La période montrée quand un axe est en colonnes : celle qu'on a choisie tant que l'individu
// affiché a un point à cette date, sinon la plus récente.
export const resolvePeriode = ({
  periodes,
  chosen,
}: {
  periodes: ReadonlyArray<string>
  chosen: string | null
}): string => {
  if (chosen !== null && periodes.includes(chosen)) return chosen
  return periodes.at(-1) ?? ''
}

// Les modalités d'une combinaison au format de `GET /indicateurs/{id}/valeurs`.
export const modalitesOf = (ids: CombinaisonIds): string[] => ids.filter((id) => id !== TOUS_ID)

export type CelluleTone = 'active' | 'precedent'

export const toneOf = ({
  isActive,
  isPrecedent,
}: {
  isActive: boolean
  isPrecedent: boolean
}): CelluleTone | undefined => {
  if (isActive) return 'active'
  if (isPrecedent) return 'precedent'
  return undefined
}

// Libellé accessible d'une cellule : « Ain, Opérateur : Orange × Tous (Type de fraude) ». Sans
// axe, l'individu seul.
export const celluleLabelOf = ({
  axes,
  ids,
  individuNom,
}: {
  axes: ReadonlyArray<AxeTableau>
  ids: CombinaisonIds
  individuNom: string
}): string => {
  if (ids.length === 0) return individuNom
  const combinaison = ids
    .map((id, index) => {
      const axe = axes[index]
      const nom = axe?.tree.get(id)?.nom ?? id
      return id === TOUS_ID ? nom : `${axe?.nom ?? ''} : ${nom}`
    })
    .join(' × ')
  return `${individuNom}, ${combinaison}`
}

// Ce que vaut une cellule, en toutes lettres : son libellé accessible remplace son contenu, et
// les repères visuels (« ↳ », « ? », « · », couleur) ne se lisent pas à l'oreille.
export const describeCelluleValeur = (cellule: CelluleValeur): string => {
  const valeur = formatNumberFr(cellule.value ?? 0)
  switch (cellule.statut) {
    case 'absente':
      return 'jamais saisie'
    case 'manquante':
      return 'pas encore de valeur'
    case 'reportee':
      return `${valeur}, valeur reportée`
    case 'saisie':
      return `${valeur}, valeur saisie`
    case 'calculee': {
      if (cellule.present >= cellule.expected) return `${valeur}, valeur calculée`
      const subject = pluralize({
        count: cellule.present,
        singular: `enfant sur ${cellule.expected} a`,
        plural: `enfants sur ${cellule.expected} ont`,
      })
      return `${valeur}, valeur calculée, ${cellule.present} ${subject} une valeur`
    }
  }
}

// Le message d'un échec de lecture du cube : celui de l'API quand elle refuse (trop de
// combinaisons), sinon un message générique qui ne présume pas de la cause.
export const describeLoadError = ({
  status,
  body,
}: {
  status: number | null
  body: unknown
}): string => {
  const parsed = errorApiModelSchema.safeParse(body)
  if (status === 400 && parsed.success) return parsed.data.message
  if (status === 404) return 'Le tableau des valeurs n’est pas disponible pour cet indicateur.'
  return 'Les valeurs n’ont pas pu être chargées. Réessayez dans quelques instants.'
}

export type TableauEmptyState = { text: string; tone: 'muted' | 'error' }

// Ce que l'onglet dit à la place du tableau, tant qu'il n'a aucune valeur à montrer : des
// lectures sont en cours, la lecture a échoué, ou il n'y a rien pour ce qu'on affiche. `null`
// dès qu'il y a des valeurs : une lecture en cours ou en échec se signale alors dans ses
// cellules, sans masquer les autres.
export const describeEmptyState = ({
  isPending,
  error,
  periodes,
}: {
  isPending: boolean
  error: { status: number | null; body: unknown } | null
  periodes: ReadonlyArray<string>
}): TableauEmptyState | null => {
  if (periodes.length > 0) return null
  if (isPending) return { text: 'Chargement des valeurs…', tone: 'muted' }
  if (error) return { text: describeLoadError(error), tone: 'error' }
  return { text: 'Aucune valeur à afficher.', tone: 'muted' }
}
