import { type ReactNode } from 'react'

import { clsxm } from './clsxm'
import { type PivotCell, type PivotEmphasis, PivotTableCell } from './PivotTableCell'
import { type PivotHeader, PivotTableHeaderLabel } from './PivotTableHeaderLabel'

export type { PivotCell, PivotCellTone, PivotEmphasis } from './PivotTableCell'
export type { PivotHeader } from './PivotTableHeaderLabel'

const EMPHASIS_RANK: Record<PivotEmphasis, number> = { base: 0, subtotal: 1, total: 2 }
const EMPHASIS_BY_RANK: ReadonlyArray<PivotEmphasis> = ['base', 'subtotal', 'total']

const strongestOf = (levels: ReadonlyArray<PivotEmphasis | undefined>): PivotEmphasis =>
  EMPHASIS_BY_RANK[Math.max(...levels.map((level) => EMPHASIS_RANK[level ?? 'base']))] ?? 'base'

const HEADER_CLASS: Record<PivotEmphasis, string> = {
  base: 'bg-surface font-normal',
  subtotal: 'bg-surface-muted font-medium',
  total: 'bg-surface-tinted font-bold',
}

const ROW_INDENT_PX = 16

// Tableau croisé à en-têtes collants : des lignes (éventuellement en arbre, repliables), des
// colonnes, et une cellule par croisement que l'appelant décrit.
export function PivotTable({
  corner,
  rows,
  columns,
  cellOf,
}: {
  corner: ReactNode
  rows: ReadonlyArray<PivotHeader>
  columns: ReadonlyArray<PivotHeader>
  cellOf: (params: { row: PivotHeader; column: PivotHeader }) => PivotCell
}) {
  return (
    <table className="w-max border-separate border-spacing-0 text-sm">
      <thead>
        <tr>
          <th
            scope="col"
            className="sticky top-0 left-0 z-30 min-w-56 border-r border-b border-border-strong bg-surface-muted px-3 py-2 text-left text-xs font-medium text-text-muted"
          >
            {corner}
          </th>
          {columns.map((column) => (
            <th
              key={column.id}
              scope="col"
              // Le nom de l'en-tête, sans le libellé du bouton qui le replie.
              aria-label={column.name}
              title={column.title ?? column.name}
              className={clsxm(
                'sticky top-0 z-20 min-w-28 border-r border-b border-border-strong px-3 py-2 text-right align-bottom text-xs whitespace-nowrap text-text',
                HEADER_CLASS[column.emphasis ?? 'base'],
                column.highlighted && 'bg-primary-tinted text-primary',
              )}
            >
              <PivotTableHeaderLabel header={column} align="right" />
            </th>
          ))}
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.id}>
            <th
              scope="row"
              aria-label={row.name}
              title={row.title ?? row.name}
              className={clsxm(
                'sticky left-0 z-10 max-w-md border-r border-b border-r-border-strong border-b-border px-2 py-1 text-left text-sm',
                HEADER_CLASS[row.emphasis ?? 'base'],
                row.highlighted && 'bg-primary-tinted text-primary',
              )}
            >
              <div style={{ paddingLeft: (row.depth ?? 0) * ROW_INDENT_PX }}>
                <PivotTableHeaderLabel header={row} align="left" />
              </div>
            </th>
            {columns.map((column) => (
              <PivotTableCell
                key={column.id}
                cell={cellOf({ row, column })}
                emphasis={strongestOf([row.emphasis, column.emphasis])}
              />
            ))}
          </tr>
        ))}
      </tbody>
    </table>
  )
}
