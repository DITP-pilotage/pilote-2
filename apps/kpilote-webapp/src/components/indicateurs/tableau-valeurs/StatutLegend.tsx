import { type StatutCellule, STATUTS_CELLULE } from '@pilote/kpilote-shared/valeursCombinaison'

import { STATUT_CELL_CLASS } from '@/components/indicateurs/tableau-valeurs/statutCellClass'
import { clsxm } from '@/lib/clsxm'

const LEGEND: Record<StatutCellule, { label: string; sample: string }> = {
  saisie: { label: 'Saisie', sample: '42' },
  reportee: { label: 'Reportée', sample: '↳ 42' },
  manquante: { label: 'Pas encore de valeur', sample: '?' },
  absente: { label: 'Jamais saisie', sample: '·' },
  calculee: { label: 'Calculée par l’API', sample: '84' },
}

export function StatutLegend() {
  return (
    <div className="flex flex-wrap items-center gap-x-5 gap-y-2 border-t border-border px-6 py-2 text-xs text-text-muted">
      {STATUTS_CELLULE.map((statut) => (
        <span key={statut} className="inline-flex items-center gap-1.5">
          <span
            className={clsxm(
              'inline-flex h-5 min-w-9 items-center justify-end rounded-sm border border-border px-1.5 tabular-nums',
              STATUT_CELL_CLASS[statut],
              statut === 'calculee' && 'bg-surface-muted font-medium',
            )}
          >
            {LEGEND[statut].sample}
          </span>
          {LEGEND[statut].label}
        </span>
      ))}
      <span className="ml-auto">
        Case blanche : ni la ligne ni la colonne n’a d’enfant ; teintée : agrégat, plus foncée pour
        le total. En orange, le nombre d’enfants qui ont une valeur sur le nombre attendu.
      </span>
    </div>
  )
}
