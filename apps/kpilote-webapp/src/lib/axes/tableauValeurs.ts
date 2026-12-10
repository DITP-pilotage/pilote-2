import { type FonctionAgregationAxe } from '@pilote/kpilote-shared/axe'
import { errorApiModelSchema } from '@pilote/kpilote-shared/error'
import { MAX_INDIVIDUS_PAR_REQUETE } from '@pilote/kpilote-shared/individusCsv'
import {
  buildModaliteTree,
  depthFirst,
  type ModaliteTree,
  TOUS_ID,
} from '@pilote/kpilote-shared/modaliteTree'
import {
  type ValeurAvancementResumeApiModel,
  type ValeursCombinaisonApiModel,
} from '@pilote/kpilote-shared/valeurAvancement'
import {
  buildAxeIndexByModalite,
  buildSeriesByCombinaison,
  type CelluleValeur,
  type CombinaisonIds,
  combinaisonKey,
  listPeriodes,
  type SerieCombinaison,
  type SeriesByCombinaison,
} from '@pilote/kpilote-shared/valeursCombinaison'
import { chunk, groupBy, sortBy } from 'es-toolkit'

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
export type CelluleCible = { individu: string; ids: CombinaisonIds; periode: string }

const withHeader = (
  cellule: CelluleCible,
  { dimension, id }: { dimension: Dimension; id: string },
): CelluleCible => {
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
  fixed: CelluleCible
  row: string
  column: string
}): CelluleCible =>
  [
    { dimension: layout.rows, id: row },
    { dimension: layout.columns, id: column },
  ].reduce(withHeader, fixed)

export const serieKey = ({ individu, ids }: { individu: string; ids: CombinaisonIds }): string =>
  `${individu}|${combinaisonKey(ids)}`

// Les séries que montre le tableau, par individu puis par combinaison.
export type SeriesByIndividu = ReadonlyMap<string, SeriesByCombinaison>

// Une lecture de `GET /indicateurs/{id}/valeurs` : une combinaison, quelques individus.
export type LectureIndividus = { ids: CombinaisonIds; individuIds: ReadonlyArray<string> }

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
export const listLectures = ({
  combinaisons,
  fratries,
}: {
  combinaisons: ReadonlyArray<CombinaisonIds>
  fratries: ReadonlyArray<ReadonlyArray<string>>
}): LectureIndividus[] =>
  combinaisons.flatMap((ids) =>
    fratries.flatMap((fratrie) =>
      chunk([...fratrie], MAX_INDIVIDUS_PAR_REQUETE).map((part) => ({ ids, individuIds: part })),
    ),
  )

// Les cellules dont la lecture n'est pas encore revenue, par `serieKey` : le tableau reste
// affiché pendant qu'on déplie un individu ou une modalité, seules ces cellules attendent.
export const listPendingKeys = ({
  lectures,
  pending,
}: {
  lectures: ReadonlyArray<LectureIndividus>
  // Dans l'ordre des lectures.
  pending: ReadonlyArray<boolean>
}): Set<string> =>
  new Set(
    lectures.flatMap((lecture, index) =>
      pending[index]
        ? lecture.individuIds.map((individu) => serieKey({ individu, ids: lecture.ids }))
        : [],
    ),
  )

export const buildSeriesByIndividu = (
  lectures: ReadonlyArray<{
    ids: CombinaisonIds
    items: ReadonlyArray<ValeurAvancementResumeApiModel>
  }>,
): SeriesByIndividu => {
  const series = new Map<string, Map<string, SerieCombinaison>>()
  for (const { ids, items } of lectures) {
    const byIndividu = groupBy(items, (item) => item.individu)
    for (const [individu, valeurs] of Object.entries(byIndividu)) {
      const byCombinaison = series.get(individu) ?? new Map<string, SerieCombinaison>()
      byCombinaison.set(combinaisonKey(ids), {
        ids,
        valeurs: sortBy(valeurs, [(point) => point.date]),
      })
      series.set(individu, byCombinaison)
    }
  }
  return series
}

// Chaque date où au moins un individu a un point, sur au moins une combinaison.
export const listPeriodesOfIndividus = (series: SeriesByIndividu): string[] =>
  [...new Set([...series.values()].flatMap((byCombinaison) => listPeriodes(byCombinaison)))].sort()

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

export const toggleIn = ({ set, id }: { set: ReadonlySet<string>; id: string }): Set<string> => {
  const next = new Set(set)
  if (next.has(id)) next.delete(id)
  else next.add(id)
  return next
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
    case 'calculee':
      return cellule.present < cellule.expected
        ? `${valeur}, valeur calculée, ${cellule.present} enfants sur ${cellule.expected} ont une valeur`
        : `${valeur}, valeur calculée`
  }
}

// Le message d'un échec de lecture du cube : celui de l'API quand elle refuse (trop de
// combinaisons), sinon un message générique qui ne présume pas de la cause.
export const describeChargementError = ({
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

// Ce que l'onglet dit à la place du tableau : la lecture en cours, son échec, ou aucune valeur
// pour ce qu'on affiche. `null` quand il y a des valeurs à montrer.
export const describeEmptyState = ({
  isPending,
  error,
  periodes,
}: {
  isPending: boolean
  error: { status: number | null; body: unknown } | null
  periodes: ReadonlyArray<string>
}): TableauEmptyState | null => {
  if (error) return { text: describeChargementError(error), tone: 'error' }
  if (isPending) return { text: 'Chargement des valeurs…', tone: 'muted' }
  if (periodes.length === 0) return { text: 'Aucune valeur à afficher.', tone: 'muted' }
  return null
}
