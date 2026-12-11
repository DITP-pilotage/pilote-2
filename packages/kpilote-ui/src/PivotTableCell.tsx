import { type ReactNode } from 'react'

import { clsxm } from './clsxm'

// Poids d'une ligne ou d'une colonne : `base` pour une donnée de détail, `subtotal` pour un
// regroupement, `total` pour la marginale. Une cellule prend le poids le plus fort de sa ligne
// et de sa colonne.
export type PivotEmphasis = 'base' | 'subtotal' | 'total'

export type PivotCellTone = 'active' | 'precedent'

export type PivotCell = {
  content: ReactNode
  tone?: PivotCellTone | undefined
  className?: string | undefined
  label?: string | undefined
  // Sans action, la cellule n'est pas un bouton : elle ne prend pas le focus.
  onActivate?: (() => void) | undefined
}

const EMPHASIS_CLASS: Record<PivotEmphasis, string> = {
  base: 'bg-surface',
  subtotal: 'bg-surface-muted font-medium',
  total: 'bg-surface-tinted font-bold',
}

const TONE_CLASS: Record<PivotCellTone, string> = {
  // Un anneau intérieur : il reste dans la case, sans déborder sur les bordures voisines.
  active: 'ring-2 ring-inset ring-primary',
  precedent: 'bg-primary-tinted',
}

const CONTENT_CLASS = 'flex h-full w-full items-center justify-end gap-1 px-3'

export function PivotTableCell({ cell, emphasis }: { cell: PivotCell; emphasis: PivotEmphasis }) {
  return (
    <td
      aria-label={cell.onActivate ? undefined : cell.label}
      className={clsxm(
        'h-8 min-w-28 border-r border-b border-border p-0 text-right tabular-nums',
        EMPHASIS_CLASS[emphasis],
        cell.className,
        cell.tone && TONE_CLASS[cell.tone],
      )}
    >
      {cell.onActivate ? (
        <button
          type="button"
          onClick={cell.onActivate}
          aria-label={cell.label}
          aria-pressed={cell.tone === 'active'}
          className={CONTENT_CLASS}
        >
          {cell.content}
        </button>
      ) : (
        <div className={CONTENT_CLASS}>{cell.content}</div>
      )}
    </td>
  )
}
