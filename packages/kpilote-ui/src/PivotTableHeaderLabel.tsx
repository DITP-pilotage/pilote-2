import { ChevronDown, ChevronRight } from 'lucide-react'
import { type ReactNode } from 'react'

import { clsxm } from './clsxm'
import { type PivotEmphasis } from './PivotTableCell'

export type PivotHeader = {
  id: string
  // Nom en texte brut, pour les libellés accessibles et l'infobulle d'un libellé tronqué.
  name: string
  label: ReactNode
  title?: string | undefined
  // Retrait, en niveaux, d'une ligne d'arbre.
  depth?: number | undefined
  emphasis?: PivotEmphasis | undefined
  // Repère devant le libellé (pastille de type, icône…).
  marker?: ReactNode | undefined
  toggle?: { isCollapsed: boolean; onToggle: () => void } | undefined
  highlighted?: boolean | undefined
}

export function PivotTableHeaderLabel({
  header,
  align,
}: {
  header: PivotHeader
  align: 'left' | 'right'
}) {
  return (
    <span className={clsxm('flex items-center gap-1.5', align === 'right' && 'justify-end')}>
      {header.toggle ? (
        <button
          type="button"
          onClick={header.toggle.onToggle}
          aria-expanded={!header.toggle.isCollapsed}
          aria-label={`${header.toggle.isCollapsed ? 'Déplier' : 'Replier'} ${header.name}`}
          className="flex size-5 items-center justify-center rounded text-text-muted hover:bg-surface-muted hover:text-primary"
        >
          {header.toggle.isCollapsed ? (
            <ChevronRight className="size-3.5" />
          ) : (
            <ChevronDown className="size-3.5" />
          )}
        </button>
      ) : null}
      {header.marker}
      <span className="truncate">{header.label}</span>
    </span>
  )
}
