import { depthFirst, type ModaliteKind } from '@pilote/kpilote-shared/modaliteTree'
import { type CelluleValeur } from '@pilote/kpilote-shared/valeursCombinaison'
import {
  type PivotCell,
  type PivotEmphase,
  type PivotHeader,
  PivotTable,
} from '@pilote/kpilote-ui/PivotTable'

import { STATUT_CELL_CLASS } from '@/components/indicateurs/tableau-valeurs/statutCellClass'
import { StatutLegend } from '@/components/indicateurs/tableau-valeurs/StatutLegend'
import { ValeurCellule } from '@/components/indicateurs/tableau-valeurs/ValeurCellule'
import { type IndividuVisible } from '@/lib/axes/individusTree'
import {
  type AxeTableau,
  buildCellule,
  type CelluleCible,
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

const KIND_EMPHASE: Record<ModaliteKind, PivotEmphase> = {
  feuille: 'base',
  parente: 'sous-total',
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
  pendingKeys,
  celluleOf,
  nomOfIndividu,
  formatPeriode,
  onToggle,
  onToggleIndividu,
  onActivate,
}: {
  axes: ReadonlyArray<AxeTableau>
  // Les individus d'un bord du tableau, dans l'ordre de leur hiérarchie dépliée.
  individus: ReadonlyArray<IndividuVisible>
  layout: Layout
  periodes: ReadonlyArray<string>
  // La valeur de chaque dimension laissée hors du tableau.
  fixed: CelluleCible
  collapsedByAxe: Readonly<Record<string, ReadonlySet<string>>>
  active: CelluleCible | null
  // `serieKey` des cellules qui alimentent la cellule active, à sa période.
  precedents: ReadonlySet<string>
  // `serieKey` des cellules dont la lecture est en cours.
  pendingKeys: ReadonlySet<string>
  celluleOf: (cible: CelluleCible) => CelluleValeur
  nomOfIndividu: (individuId: string) => string
  formatPeriode: (periode: string) => string
  onToggle: (target: { axeId: string; id: string }) => void
  onToggleIndividu: (target: { id: string; isOpen: boolean }) => void
  onActivate: (cible: CelluleCible) => void
}) {
  const headersOfAxe = ({ axe, edge }: { axe: AxeTableau; edge: Edge }): PivotHeader[] => {
    const collapsed = collapsedByAxe[axe.id] ?? new Set<string>()
    return depthFirst({ tree: axe.tree, isOpen: (id) => !collapsed.has(id) }).map((node) => ({
      id: node.id,
      name: node.nom,
      label: node.nom,
      // L'arbre ne se met en retrait qu'en lignes.
      depth: edge === 'rows' ? node.niveau : 0,
      emphase: KIND_EMPHASE[node.kind],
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
        title: id,
        depth: edge === 'rows' ? depth : 0,
        emphase: KIND_EMPHASE[kind],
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
    const cible = buildCellule({ layout, fixed, row: row.id, column: column.id })
    const key = serieKey(cible)
    const label = celluleLabelOf({
      axes,
      ids: cible.ids,
      individuNom: nomOfIndividu(cible.individu),
    })
    if (pendingKeys.has(key)) {
      return {
        content: <span className="text-text-subtle">…</span>,
        label: `${label}, ${formatPeriode(cible.periode)} : chargement`,
      }
    }
    const cellule = celluleOf(cible)
    const isSamePeriode = active?.periode === cible.periode
    const isActive = active !== null && isSamePeriode && serieKey(active) === key
    const isPrecedent = isSamePeriode && precedents.has(key)
    return {
      content: <ValeurCellule cellule={cellule} />,
      className: STATUT_CELL_CLASS[cellule.statut],
      tone: toneOf({ isActive, isPrecedent }),
      label: `${label}, ${formatPeriode(cible.periode)} : ${describeCelluleValeur(cellule)}`,
      onActivate: () => onActivate(cible),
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
