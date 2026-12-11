import { type AlerteIndicateur } from '@pilote/kpilote-shared/situation'
import { pluralize } from '@pilote/kpilote-shared/texte'
import { Check } from 'lucide-react'

import { ALERTE_AFFICHAGE } from '@/components/coup-oeil/alerteAffichage'
import { clsxm } from '@/lib/clsxm'

// Comme une pastille de confiance : une alerte sans indicateur ne se clique plus,
// sauf si elle est déjà sélectionnée, pour pouvoir la retirer.
export function AlerteToggle({
  alerte,
  count,
  isSelected,
  onToggle,
}: {
  alerte: AlerteIndicateur
  count: number
  isSelected: boolean
  onToggle: () => void
}) {
  const affichage = ALERTE_AFFICHAGE[alerte]
  const Icon = affichage.icon
  const isEmpty = count === 0 && !isSelected
  return (
    <button
      type="button"
      aria-pressed={isSelected}
      disabled={isEmpty}
      onClick={onToggle}
      className={clsxm(
        'flex cursor-pointer flex-col gap-1 rounded-md border bg-surface p-4 text-left transition-colors',
        'disabled:cursor-default disabled:opacity-60',
        isSelected
          ? 'border-primary bg-primary-tinted ring-1 ring-primary'
          : 'border-border enabled:hover:border-primary',
      )}
    >
      <span className="flex items-center gap-2">
        <span
          className={clsxm(
            'flex size-7 shrink-0 items-center justify-center rounded-full',
            affichage.iconClassName,
          )}
        >
          <Icon className="size-4" aria-hidden />
        </span>
        <span className="text-2xl font-extrabold tabular-nums leading-none">{count}</span>
        <span className="font-bold">
          {pluralize({ count, singular: affichage.singular, plural: affichage.plural })}
        </span>
      </span>
      {isSelected ? (
        <span className="flex items-center gap-1 text-xs font-bold text-primary">
          <Check className="size-3.5" aria-hidden />
          Filtre actif
        </span>
      ) : (
        <span className="text-xs text-text-muted">{affichage.hint}</span>
      )}
    </button>
  )
}
