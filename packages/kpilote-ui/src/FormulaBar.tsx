import { type ReactNode } from 'react'

import { clsxm } from './clsxm'

// Barre de formule d'un tableau : la référence de la cellule choisie, puis d'où vient sa valeur.
// Au-dessus du tableau par défaut ; `className` la place ailleurs (filet, hauteur).
export function FormulaBar({
  reference,
  children,
  className,
}: {
  reference: ReactNode
  children: ReactNode
  className?: string
}) {
  return (
    <div
      className={clsxm(
        'flex min-h-12 items-stretch border-b border-border bg-surface text-sm',
        className,
      )}
    >
      <div className="flex w-72 shrink-0 items-center border-r border-border px-3 text-xs font-medium text-text-muted">
        {reference}
      </div>
      <div
        aria-hidden
        className="flex shrink-0 items-center border-r border-border px-3 font-serif text-text-subtle italic"
      >
        fx
      </div>
      {/* Annoncée à chaque changement : le focus reste sur la cellule choisie. */}
      <div aria-live="polite" className="flex min-w-0 flex-1 items-center px-3 py-2 text-text">
        {children}
      </div>
    </div>
  )
}
