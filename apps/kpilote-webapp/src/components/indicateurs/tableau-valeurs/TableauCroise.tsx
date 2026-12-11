import { depthFirst, type ModaliteKind } from '@pilote/kpilote-shared/modaliteTree'
import { type CelluleValeur } from '@pilote/kpilote-shared/valeursCombinaison'
import {
  type PivotCell,
  type PivotEmphasis,
  type PivotHeader,
  PivotTable,
} from '@pilote/kpilote-ui/PivotTable'

import { STATUT_CELL_CLASS } from '@/components/indicateurs/tableau-valeurs/statutCellClass'
import { StatutLegend } from '@/components/indicateurs/tableau-valeurs/StatutLegend'
import { ValeurCellule } from '@/components/indicateurs/tableau-valeurs/ValeurCellule'
import { type VisibleIndividu } from '@/lib/axes/individusTree'
import {
  type AxeTableau,
  buildCellule,
  type CelluleTarget,
  celluleLabelOf,
  describeCelluleValeur,
  type Dimension,
  DIMENSION_INDIVIDUS,
  DIMENSION_PERIODES,
  type Layout,
  serieKey,
  toneOf,
} from '@/lib/axes/tableauValeurs'
import { clsxm } from '@/lib/clsxm'

const KIND_DOT: Record<ModaliteKind, string> = {
  feuille: 'bg-success-425',
  parente: 'bg-primary',
  tous: 'bg-text',
}

const EMPHASIS_BY_KIND: Record<ModaliteKind, PivotEmphasis> = {
  feuille: 'base',
  parente: 'subtotal',
  tous: 'total',
}

type Edge = 'rows' | 'columns'

export function TableauCroise({
  axes,
  individus,
  layout,
  periodes,
  fixed,
  collapsedByAxe,
  active,
  precedents,
  precedentsPeriode,
  pendingKeys,
  failedKeys,
  celluleOf,
  nomOfIndividu,
  formatPeriode,
  onToggle,
  onToggleIndividu,
  onActivate,
}: {
  axes: ReadonlyArray<AxeTableau>
  // Les individus d'un bord du tableau, dans l'ordre de leur hiérarchie dépliée.
  individus: ReadonlyArray<VisibleIndividu>
  layout: Layout
  periodes: ReadonlyArray<string>
  // La valeur de chaque dimension laissée hors du tableau.
  fixed: CelluleTarget
  collapsedByAxe: Readonly<Record<string, ReadonlySet<string>>>
  active: CelluleTarget | null
  // `serieKey` des cellules qui alimentent la cellule expliquée, à sa période.
  precedents: ReadonlySet<string>
  precedentsPeriode: string | null
  // `serieKey` des cellules dont la lecture est en cours.
  pendingKeys: ReadonlySet<string>
  // `serieKey` des cellules dont la lecture a échoué.
  failedKeys: ReadonlySet<string>
  celluleOf: (target: CelluleTarget) => CelluleValeur
  nomOfIndividu: (individuId: string) => string
  formatPeriode: (periode: string) => string
  onToggle: (node: { axeId: string; id: string }) => void
  onToggleIndividu: (node: { id: string; isOpen: boolean }) => void
  onActivate: (target: CelluleTarget) => void
}) {
  const headersOfAxe = ({ axe, edge }: { axe: AxeTableau; edge: Edge }): PivotHeader[] => {
    const collapsed = collapsedByAxe[axe.id] ?? new Set<string>()
    return depthFirst({ tree: axe.tree, isOpen: (id) => !collapsed.has(id) }).map((node) => ({
      id: node.id,
      name: node.nom,
      label: node.nom,
      // L'arbre ne se met en retrait qu'en lignes.
      depth: edge === 'rows' ? node.niveau : 0,
      emphasis: EMPHASIS_BY_KIND[node.kind],
      marker: <span className={clsxm('size-2 shrink-0 rounded-full', KIND_DOT[node.kind])} />,
      toggle:
        node.children.length > 0
          ? {
              isCollapsed: collapsed.has(node.id),
              onToggle: () => onToggle({ axeId: axe.id, id: node.id }),
            }
          : undefined,
    }))
  }

  const headersOf = ({ dimension, edge }: { dimension: Dimension; edge: Edge }): PivotHeader[] => {
    if (dimension === DIMENSION_INDIVIDUS) {
      return individus.map(({ id, nom, depth, kind, isOpen }) => ({
        id,
        name: nom,
        label: nom,
        title: `${nom} (${id})`,
        depth: edge === 'rows' ? depth : 0,
        emphasis: EMPHASIS_BY_KIND[kind],
        marker: <span className={clsxm('size-2 shrink-0 rounded-full', KIND_DOT[kind])} />,
        toggle:
          isOpen === null
            ? undefined
            : { isCollapsed: !isOpen, onToggle: () => onToggleIndividu({ id, isOpen }) },
        // L'individu choisi dans le sélecteur se repère parmi les autres.
        highlighted: individus.length > 1 && id === fixed.individu,
      }))
    }
    if (dimension === DIMENSION_PERIODES) {
      // En colonnes, le temps se lit de gauche à droite ; en lignes, la période la plus récente
      // vient en premier.
      const ordered = edge === 'rows' ? periodes.toReversed() : periodes
      return ordered.map((date) => ({
        id: date,
        name: formatPeriode(date),
        label: formatPeriode(date),
        highlighted: active?.periode === date,
      }))
    }
    const axe = axes[dimension]
    return axe ? headersOfAxe({ axe, edge }) : []
  }

  const labelOf = (dimension: Dimension): string => {
    if (dimension === DIMENSION_INDIVIDUS) return 'Individus'
    if (dimension === DIMENSION_PERIODES) return 'Périodes'
    return axes[dimension]?.nom ?? ''
  }

  const cellOf = ({ row, column }: { row: PivotHeader; column: PivotHeader }): PivotCell => {
    const target = buildCellule({ layout, fixed, row: row.id, column: column.id })
    const key = serieKey(target)
    const label = celluleLabelOf({
      axes,
      ids: target.ids,
      individuNom: nomOfIndividu(target.individu),
    })
    if (pendingKeys.has(key)) {
      return {
        content: <span className="text-text-subtle">…</span>,
        label: `${label}, ${formatPeriode(target.periode)} : chargement`,
      }
    }
    if (failedKeys.has(key)) {
      return {
        content: <span className="text-error">!</span>,
        label: `${label}, ${formatPeriode(target.periode)} : valeur non chargée`,
      }
    }
    const cellule = celluleOf(target)
    const isSamePeriode = active?.periode === target.periode
    const isActive = active !== null && isSamePeriode && serieKey(active) === key
    const isPrecedent = precedentsPeriode === target.periode && precedents.has(key)
    return {
      content: <ValeurCellule cellule={cellule} />,
      className: STATUT_CELL_CLASS[cellule.statut],
      tone: toneOf({ isActive, isPrecedent }),
      label: `${label}, ${formatPeriode(target.periode)} : ${describeCelluleValeur(cellule)}`,
      onActivate: () => onActivate(target),
    }
  }

  return (
    <>
      <div className="min-h-0 flex-1 overflow-auto">
        <PivotTable
          corner={`${labelOf(layout.rows)} ↓ · ${labelOf(layout.columns)} →`}
          rows={headersOf({ dimension: layout.rows, edge: 'rows' })}
          columns={headersOf({ dimension: layout.columns, edge: 'columns' })}
          cellOf={cellOf}
        />
      </div>
      <StatutLegend />
    </>
  )
}
